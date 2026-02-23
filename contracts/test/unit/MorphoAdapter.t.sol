// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../../src/adapters/MorphoAdapter.sol";
import "../mocks/MockMorpho.sol";
import "../mocks/MockERC20.sol";

contract MorphoAdapterTest is Test {
    MorphoAdapter adapter;
    MockMorpho mockMorpho;
    MockERC20 token;
    address vault = address(this);

    function setUp() public {
        mockMorpho = new MockMorpho();
        token = new MockERC20("Test Token", "TT");
        adapter = new MorphoAdapter(vault, address(mockMorpho));

        // Fund the adapter with tokens for supply operations.
        // The adapter calls IERC20.forceApprove then morpho.supply, which does transferFrom(adapter, morpho, amount).
        token.mint(address(adapter), 100 ether);

        // Fund mockMorpho for borrow/withdraw operations.
        // MockMorpho.borrow transfers tokens from its own balance to the receiver.
        token.mint(address(mockMorpho), 100 ether);
    }

    /// @notice supply should forward the call to Morpho and transfer tokens from adapter to Morpho.
    function test_supply_forwardsToMorpho() public {
        adapter.supply(address(token), 1 ether);

        assertEq(mockMorpho.supplyCallCount(), 1, "Morpho supply should have been called once");
        assertEq(mockMorpho.lastSupplyAmount(), 1 ether, "Morpho should have received 1 ether");
        assertEq(mockMorpho.lastSupplyAsset(), address(token), "Morpho should have received the correct asset");
    }

    /// @notice supply should revert with OnlyVault when called by a non-vault address.
    function test_supply_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(MorphoAdapter.OnlyVault.selector);
        adapter.supply(address(token), 1 ether);
    }

    /// @notice borrow should call Morpho and send tokens to the specified recipient.
    function test_borrow_sendsToRecipient() public {
        address recipient = address(0x5);

        adapter.borrow(address(token), 1 ether, recipient);

        assertEq(mockMorpho.borrowCallCount(), 1, "Morpho borrow should have been called once");
        assertEq(mockMorpho.lastBorrowAmount(), 1 ether, "Morpho should have recorded the borrow amount");
        assertEq(mockMorpho.lastBorrowReceiver(), recipient, "Morpho should have sent tokens to the recipient");
        assertEq(token.balanceOf(recipient), 1 ether, "Recipient should have received the borrowed tokens");
    }

    /// @notice protocolName should return "Morpho V2".
    function test_protocolName() public view {
        assertEq(
            keccak256(bytes(adapter.protocolName())),
            keccak256(bytes("Morpho V2")),
            "Protocol name should be Morpho V2"
        );
    }
}
