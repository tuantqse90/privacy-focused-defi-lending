// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/adapters/TownSquareAdapter.sol";
import "../../src/interfaces/ITownSquare.sol";
import "../mocks/MockTownSquare.sol";
import "../mocks/MockERC20.sol";

contract TownSquareAdapterTest is Test {
    TownSquareAdapter adapter;
    MockSpokeController mockSpoke;
    MockERC20 token;
    address vault = address(this);
    address recipient = address(0x5);

    function setUp() public {
        token = new MockERC20("Wrapped MON", "WMON");
        mockSpoke = new MockSpokeController();

        adapter = new TownSquareAdapter(vault, address(mockSpoke));

        // Fund adapter with tokens for supply/repay operations
        token.mint(address(adapter), 100 ether);

        // Fund mockSpoke for borrow/withdraw operations
        token.mint(address(mockSpoke), 100 ether);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Supply
    // ──────────────────────────────────────────────────────────────────────────

    function test_supply_callsSpokeWithDepositAction() public {
        adapter.supply(address(token), 1 ether);

        assertEq(mockSpoke.callCount(), 1, "SpokeController should be called once");
        (TSAction action, address tok, uint256 amount,) = mockSpoke.lastAction();
        assertEq(uint8(action), uint8(TSAction.Deposit), "Action should be Deposit");
        assertEq(tok, address(token), "Token should match");
        assertEq(amount, 1 ether, "Amount should be 1 ether");
    }

    function test_supply_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(TownSquareAdapter.OnlyVault.selector);
        adapter.supply(address(token), 1 ether);
    }

    function test_supply_revert_zeroAmount() public {
        vm.expectRevert(TownSquareAdapter.ZeroAmount.selector);
        adapter.supply(address(token), 0);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Borrow
    // ──────────────────────────────────────────────────────────────────────────

    function test_borrow_callsSpokeAndForwardsToRecipient() public {
        adapter.borrow(address(token), 1 ether, recipient);

        assertEq(mockSpoke.callCount(), 1, "SpokeController should be called once");
        (TSAction action,, uint256 amount,) = mockSpoke.lastAction();
        assertEq(uint8(action), uint8(TSAction.Borrow), "Action should be Borrow");
        assertEq(amount, 1 ether, "Amount should be 1 ether");
        assertEq(token.balanceOf(recipient), 1 ether, "Recipient should hold borrowed tokens");
    }

    function test_borrow_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(TownSquareAdapter.OnlyVault.selector);
        adapter.borrow(address(token), 1 ether, recipient);
    }

    function test_borrow_revert_zeroRecipient() public {
        vm.expectRevert(TownSquareAdapter.ZeroAddress.selector);
        adapter.borrow(address(token), 1 ether, address(0));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Repay
    // ──────────────────────────────────────────────────────────────────────────

    function test_repay_callsSpokeWithRepayAction() public {
        adapter.repay(address(token), 1 ether);

        assertEq(mockSpoke.callCount(), 1, "SpokeController should be called once");
        (TSAction action,, uint256 amount,) = mockSpoke.lastAction();
        assertEq(uint8(action), uint8(TSAction.Repay), "Action should be Repay");
        assertEq(amount, 1 ether, "Amount should be 1 ether");
    }

    function test_repay_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(TownSquareAdapter.OnlyVault.selector);
        adapter.repay(address(token), 1 ether);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Withdraw
    // ──────────────────────────────────────────────────────────────────────────

    function test_withdraw_callsSpokeAndForwardsToRecipient() public {
        adapter.withdraw(address(token), 1 ether, recipient);

        assertEq(mockSpoke.callCount(), 1, "SpokeController should be called once");
        (TSAction action,, uint256 amount,) = mockSpoke.lastAction();
        assertEq(uint8(action), uint8(TSAction.Withdraw), "Action should be Withdraw");
        assertEq(amount, 1 ether, "Amount should be 1 ether");
        assertEq(token.balanceOf(recipient), 1 ether, "Recipient should hold withdrawn tokens");
    }

    function test_withdraw_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(TownSquareAdapter.OnlyVault.selector);
        adapter.withdraw(address(token), 1 ether, recipient);
    }

    function test_withdraw_revert_zeroRecipient() public {
        vm.expectRevert(TownSquareAdapter.ZeroAddress.selector);
        adapter.withdraw(address(token), 1 ether, address(0));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Liquidate
    // ──────────────────────────────────────────────────────────────────────────

    function test_liquidate_repaysDebtViaSpokeController() public {
        // Set up a second token as debt asset
        MockERC20 debtToken = new MockERC20("USDC", "USDC");
        debtToken.mint(address(adapter), 10 ether);

        // Set up mock oracles via forge vm.mockCall
        address collateralOracle = address(0xC01);
        address debtOracle = address(0xD01);
        adapter.setOracle(address(token), collateralOracle);
        adapter.setOracle(address(debtToken), debtOracle);

        // Mock Chainlink responses: collateral = $2000, debt = $1
        vm.mockCall(
            collateralOracle,
            abi.encodeWithSignature("latestRoundData()"),
            abi.encode(uint80(1), int256(200000000000), uint256(0), block.timestamp, uint80(1))
        );
        vm.mockCall(collateralOracle, abi.encodeWithSignature("decimals()"), abi.encode(uint8(8)));

        vm.mockCall(
            debtOracle,
            abi.encodeWithSignature("latestRoundData()"),
            abi.encode(uint80(1), int256(100000000), uint256(0), block.timestamp, uint80(1))
        );
        vm.mockCall(debtOracle, abi.encodeWithSignature("decimals()"), abi.encode(uint8(8)));

        // Mock SpokeController to accept repayment
        debtToken.mint(address(mockSpoke), 0); // SpokeController doesn't need balance for repay

        address borrower = address(0x7);
        uint256 seized = adapter.liquidate(address(token), address(debtToken), 5 ether, borrower);

        // Check SpokeController was called with Repay
        (TSAction action, address tok, uint256 amount,) = mockSpoke.lastAction();
        assertEq(uint8(action), uint8(TSAction.Repay), "Should repay via SpokeController");
        assertEq(tok, address(debtToken), "Should repay debt token");
        assertEq(amount, 5 ether, "Should repay 5 ether of debt");

        // Check collateral seized calculation: (5 * 1 * 10500) / (2000 * 10000) = 0.002625 ether
        // With 5% bonus: debtValue = 5 * 1e18 = 5e18, collateralPrice = 2000e18
        // seized = (5e18 * 1e18 * 10500) / (2000e18 * 10000) = 2625000000000000 = 0.002625e18
        assertEq(seized, 2625000000000000, "Collateral seized should match calculation");
    }

    function test_liquidate_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(TownSquareAdapter.OnlyVault.selector);
        adapter.liquidate(address(token), address(token), 1 ether, address(0x7));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Metadata & Risk Parameters
    // ──────────────────────────────────────────────────────────────────────────

    function test_protocolName() public view {
        assertEq(
            keccak256(bytes(adapter.protocolName())),
            keccak256(bytes("TownSquare")),
            "Protocol name should be TownSquare"
        );
    }

    function test_getLiquidationThreshold_default() public view {
        assertEq(adapter.getLiquidationThreshold(address(token)), 8250, "Default threshold 82.5%");
    }

    function test_getLiquidationThreshold_custom() public {
        adapter.setLiquidationThreshold(address(token), 8500);
        assertEq(adapter.getLiquidationThreshold(address(token)), 8500, "Custom threshold 85%");
    }

    function test_getLiquidationBonus_default() public view {
        assertEq(adapter.getLiquidationBonus(address(token)), 500, "Default bonus 5%");
    }

    function test_getCloseFactor() public view {
        assertEq(adapter.getCloseFactor(), 5000, "Default close factor 50%");
    }

    function test_defaultGasLimit() public view {
        assertEq(adapter.defaultGasLimit(), 200_000, "Default gas limit 200k");
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin
    // ──────────────────────────────────────────────────────────────────────────

    function test_setAssetId() public {
        bytes32 assetId = bytes32(uint256(uint160(address(token))));
        adapter.setAssetId(address(token), assetId);
        assertEq(adapter.assetToId(address(token)), assetId, "Asset ID should be set");
    }

    function test_setDefaultGasLimit() public {
        adapter.setDefaultGasLimit(300_000);
        assertEq(adapter.defaultGasLimit(), 300_000, "Gas limit should be updated");
    }

    function test_admin_revert_onlyOwner() public {
        vm.prank(address(0x999));
        vm.expectRevert(TownSquareAdapter.OnlyOwner.selector);
        adapter.setOracle(address(token), address(0x1));
    }

    function test_constructor_revert_zeroVault() public {
        vm.expectRevert(TownSquareAdapter.ZeroAddress.selector);
        new TownSquareAdapter(address(0), address(mockSpoke));
    }

    function test_constructor_revert_zeroSpoke() public {
        vm.expectRevert(TownSquareAdapter.ZeroAddress.selector);
        new TownSquareAdapter(vault, address(0));
    }

    function test_receiveEth() public {
        // Adapter should accept ETH for Wormhole relay fees
        (bool success,) = address(adapter).call{value: 1 ether}("");
        assertTrue(success, "Adapter should accept ETH");
        assertEq(address(adapter).balance, 1 ether, "Adapter should hold ETH");
    }
}
