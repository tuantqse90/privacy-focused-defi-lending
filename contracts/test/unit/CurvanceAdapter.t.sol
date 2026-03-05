// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/adapters/CurvanceAdapter.sol";
import "../mocks/MockCurvance.sol";
import "../mocks/MockERC20.sol";

contract CurvanceAdapterTest is Test {
    CurvanceAdapter adapter;
    MockCToken mockCToken;
    MockDToken mockDToken;
    MockMarketManager mockMM;
    MockERC20 token;
    address vault = address(this);
    address recipient = address(0x5);

    function setUp() public {
        token = new MockERC20("Wrapped MON", "WMON");
        mockCToken = new MockCToken(address(token));
        mockDToken = new MockDToken(address(token));
        mockMM = new MockMarketManager();

        adapter = new CurvanceAdapter(vault, address(mockMM));

        // Register cToken and dToken for the underlying asset
        adapter.setCToken(address(token), address(mockCToken));
        adapter.setDToken(address(token), address(mockDToken));

        // Fund adapter with tokens for supply/repay operations
        token.mint(address(adapter), 100 ether);

        // Fund mockDToken for borrow operations
        token.mint(address(mockDToken), 100 ether);

        // Fund mockCToken for withdraw operations
        token.mint(address(mockCToken), 100 ether);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Supply
    // ──────────────────────────────────────────────────────────────────────────

    function test_supply_depositsIntoCToken() public {
        adapter.supply(address(token), 1 ether);

        assertEq(mockCToken.depositCallCount(), 1, "cToken deposit should be called once");
        assertEq(mockCToken.lastDepositAmount(), 1 ether, "cToken should receive 1 ether");
        assertEq(mockCToken.lastDepositReceiver(), address(adapter), "Shares should go to adapter");
    }

    function test_supply_postsCollateral() public {
        adapter.supply(address(token), 1 ether);

        assertEq(mockMM.postCollateralCallCount(), 1, "MarketManager postCollateral should be called");
        assertEq(mockMM.lastPostCollateralAccount(), address(adapter), "Collateral posted for adapter");
        assertEq(mockMM.lastPostCollateralCToken(), address(mockCToken), "Correct cToken posted");
    }

    function test_supply_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(CurvanceAdapter.OnlyVault.selector);
        adapter.supply(address(token), 1 ether);
    }

    function test_supply_revert_zeroAmount() public {
        vm.expectRevert(CurvanceAdapter.ZeroAmount.selector);
        adapter.supply(address(token), 0);
    }

    function test_supply_revert_cTokenNotSet() public {
        address unknownAsset = address(0xABC);
        vm.expectRevert(abi.encodeWithSelector(CurvanceAdapter.CTokenNotSet.selector, unknownAsset));
        adapter.supply(unknownAsset, 1 ether);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Borrow
    // ──────────────────────────────────────────────────────────────────────────

    function test_borrow_sendsToRecipient() public {
        adapter.borrow(address(token), 1 ether, recipient);

        assertEq(mockDToken.borrowCallCount(), 1, "dToken borrow should be called once");
        assertEq(mockDToken.lastBorrowAmount(), 1 ether, "Borrow amount should match");
        assertEq(mockDToken.lastBorrowReceiver(), recipient, "Tokens should go to recipient");
        assertEq(token.balanceOf(recipient), 1 ether, "Recipient should hold borrowed tokens");
    }

    function test_borrow_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(CurvanceAdapter.OnlyVault.selector);
        adapter.borrow(address(token), 1 ether, recipient);
    }

    function test_borrow_revert_dTokenNotSet() public {
        address unknownAsset = address(0xABC);
        vm.expectRevert(abi.encodeWithSelector(CurvanceAdapter.DTokenNotSet.selector, unknownAsset));
        adapter.borrow(unknownAsset, 1 ether, recipient);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Repay
    // ──────────────────────────────────────────────────────────────────────────

    function test_repay_forwardsToDToken() public {
        adapter.repay(address(token), 1 ether);

        assertEq(mockDToken.repayCallCount(), 1, "dToken repay should be called once");
        assertEq(mockDToken.lastRepayAmount(), 1 ether, "Repay amount should match");
    }

    function test_repay_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(CurvanceAdapter.OnlyVault.selector);
        adapter.repay(address(token), 1 ether);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Withdraw
    // ──────────────────────────────────────────────────────────────────────────

    function test_withdraw_sendsToRecipient() public {
        adapter.withdraw(address(token), 1 ether, recipient);

        assertEq(mockCToken.withdrawCallCount(), 1, "cToken withdraw should be called once");
        assertEq(mockCToken.lastWithdrawAmount(), 1 ether, "Withdraw amount should match");
        assertEq(mockCToken.lastWithdrawReceiver(), recipient, "Tokens should go to recipient");
        assertEq(mockCToken.lastWithdrawOwner(), address(adapter), "Owner should be adapter");
        assertEq(token.balanceOf(recipient), 1 ether, "Recipient should hold withdrawn tokens");
    }

    function test_withdraw_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(CurvanceAdapter.OnlyVault.selector);
        adapter.withdraw(address(token), 1 ether, recipient);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Liquidate
    // ──────────────────────────────────────────────────────────────────────────

    function test_liquidate_forwardsToMarketManager() public {
        MockERC20 debtToken = new MockERC20("USDC", "USDC");
        MockDToken debtDToken = new MockDToken(address(debtToken));
        adapter.setDToken(address(debtToken), address(debtDToken));
        debtToken.mint(address(adapter), 10 ether);

        address borrower = address(0x7);
        mockMM.setMockCollateralSeized(2 ether);

        uint256 seized = adapter.liquidate(address(token), address(debtToken), 5 ether, borrower);

        assertEq(mockMM.liquidateCallCount(), 1, "MarketManager liquidate should be called");
        assertEq(mockMM.lastLiquidateBorrower(), borrower, "Borrower should match");
        assertEq(mockMM.lastLiquidateDebtAmount(), 5 ether, "Debt amount should match");
        assertEq(seized, 2 ether, "Should return mock collateral seized");
    }

    function test_liquidate_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(CurvanceAdapter.OnlyVault.selector);
        adapter.liquidate(address(token), address(token), 1 ether, address(0x7));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Metadata & Risk Parameters
    // ──────────────────────────────────────────────────────────────────────────

    function test_protocolName() public view {
        assertEq(
            keccak256(bytes(adapter.protocolName())),
            keccak256(bytes("Curvance")),
            "Protocol name should be Curvance"
        );
    }

    function test_getLiquidationThreshold_default() public view {
        assertEq(adapter.getLiquidationThreshold(address(token)), 8250, "Default threshold should be 82.5%");
    }

    function test_getLiquidationThreshold_custom() public {
        adapter.setLiquidationThreshold(address(token), 9000);
        assertEq(adapter.getLiquidationThreshold(address(token)), 9000, "Custom threshold should be 90%");
    }

    function test_getLiquidationBonus_default() public view {
        assertEq(adapter.getLiquidationBonus(address(token)), 500, "Default bonus should be 5%");
    }

    function test_getCloseFactor() public view {
        assertEq(adapter.getCloseFactor(), 5000, "Default close factor should be 50%");
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin
    // ──────────────────────────────────────────────────────────────────────────

    function test_setCToken_revert_onlyOwner() public {
        vm.prank(address(0x999));
        vm.expectRevert(CurvanceAdapter.OnlyOwner.selector);
        adapter.setCToken(address(token), address(mockCToken));
    }

    function test_setDToken_revert_onlyOwner() public {
        vm.prank(address(0x999));
        vm.expectRevert(CurvanceAdapter.OnlyOwner.selector);
        adapter.setDToken(address(token), address(mockDToken));
    }

    function test_constructor_revert_zeroVault() public {
        vm.expectRevert(CurvanceAdapter.ZeroAddress.selector);
        new CurvanceAdapter(address(0), address(mockMM));
    }

    function test_constructor_revert_zeroMarketManager() public {
        vm.expectRevert(CurvanceAdapter.ZeroAddress.selector);
        new CurvanceAdapter(vault, address(0));
    }
}
