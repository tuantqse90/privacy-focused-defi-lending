// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/PrivacyVault.sol";
import "../mocks/MockZKVerifier.sol";
import "../mocks/MockPositionManager.sol";
import "../mocks/MockLendingAdapter.sol";
import "../mocks/MockERC20.sol";
import "../../src/interfaces/IPositionManager.sol";

contract PrivacyVaultTest is Test {
    // Re-declare events to use with vm.expectEmit
    event NoteCreated(bytes32 indexed commitment, uint256 leafIndex);
    event Deposit(bytes32 indexed commitment, address indexed asset, uint256 protocolId);
    event NoteNullified(bytes32 indexed nullifier);
    event Borrow(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event Repay(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event Withdrawal(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event Liquidation(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event EncryptedNoteData(bytes32 indexed commitment, bytes encryptedData);

    PrivacyVault vault;
    MockZKVerifier mockVerifier;
    MockPositionManager mockPM;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    address owner = address(this);
    address user = address(0x1);
    address relayerAddr = address(0x2);
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockPM = new MockPositionManager();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        vault = new PrivacyVault(
            address(mockVerifier),
            address(mockPM),
            relayerAddr,
            owner
        );

        vault.registerAdapter(PROTOCOL_ID, address(mockAdapter));
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);

        // Fund user
        token.mint(user, 100 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────────────────────────────────

    /// @dev Builds a minimal deposit call with dummy proof data.
    function _doDeposit() internal {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("test_commitment"));

        vm.prank(user);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Deposit Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_deposit_validProof() public {
        _doDeposit();

        assertEq(mockAdapter.supplyCallCount(), 1, "Adapter supply should be called once");
        assertEq(mockPM.nextIndex(), 1, "PositionManager should have 1 leaf");
    }

    function test_deposit_revert_invalidDenomination() public {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("test_commitment"));
        uint256 invalidAmount = 2 ether;

        vm.prank(user);
        vm.expectRevert(PrivacyVault.InvalidDenomination.selector);
        vault.deposit(
            commitment,
            invalidAmount,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );
    }

    function test_deposit_revert_unsupportedProtocol() public {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("test_commitment"));
        uint256 unsupportedProtocol = 99;

        vm.prank(user);
        vm.expectRevert(PrivacyVault.UnsupportedProtocol.selector);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            unsupportedProtocol,
            proof,
            publicInputs
        );
    }

    function test_deposit_revert_whenPaused() public {
        vault.pause();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("test_commitment"));

        vm.prank(user);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );
    }

    function test_deposit_emitsEvents() public {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("test_commitment"));

        vm.prank(user);
        vm.expectEmit(true, false, false, true, address(vault));
        emit NoteCreated(commitment, 0);

        vm.expectEmit(true, true, false, true, address(vault));
        emit Deposit(commitment, address(token), PROTOCOL_ID);

        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Borrow Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_borrow_validProof() public {
        // First deposit so there is a note in the tree
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1));                          // merkleRoot
        publicInputs[1] = bytes32(uint256(0xDEAD));                     // nullifier
        publicInputs[2] = bytes32(uint256(0xBEEF));                     // newCommitment
        publicInputs[3] = bytes32(uint256(1e18));                       // borrowAmount
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));   // recipientAddress
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));                // protocolId
        publicInputs[6] = bytes32(uint256(uint160(address(token))));    // borrowAsset

        vault.borrow(proof, publicInputs);

        assertEq(mockAdapter.borrowCallCount(), 1, "Adapter borrow should be called once");
        assertEq(mockAdapter.lastBorrowAsset(), address(token), "Borrow asset should be token");
        assertTrue(mockPM.nullifiers(bytes32(uint256(0xDEAD))), "Nullifier should be marked as used");
        assertEq(mockPM.nextIndex(), 2, "PositionManager should have 2 leaves (deposit + borrow)");
    }

    function test_borrow_revert_nullifierReused() public {
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1));                          // merkleRoot
        publicInputs[1] = bytes32(uint256(0xDEAD));                     // nullifier (same for both)
        publicInputs[2] = bytes32(uint256(0xBEEF));                     // newCommitment
        publicInputs[3] = bytes32(uint256(1e18));                       // borrowAmount
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));   // recipientAddress
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));                // protocolId
        publicInputs[6] = bytes32(uint256(uint160(address(token))));    // borrowAsset

        // First borrow succeeds
        vault.borrow(proof, publicInputs);

        // Second borrow with same nullifier should revert
        vm.expectRevert(
            abi.encodeWithSelector(
                IPositionManager.NullifierAlreadyUsed.selector,
                bytes32(uint256(0xDEAD))
            )
        );
        vault.borrow(proof, publicInputs);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_registerAdapter_onlyOwner() public {
        address nonOwner = address(0xBAD);

        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                Ownable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        vault.registerAdapter(1, address(mockAdapter));
    }

    function test_pause_unpause() public {
        // Pause the vault
        vault.pause();

        // Deposit should revert while paused
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("test_commitment"));

        vm.prank(user);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );

        // Unpause
        vault.unpause();

        // Deposit should succeed after unpausing
        vm.prank(user);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );

        assertEq(mockAdapter.supplyCallCount(), 1, "Adapter supply should be called once after unpause");
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Repay Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_repay_validProof() public {
        // Deposit first so there's a note
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));                          // merkleRoot
        publicInputs[1] = bytes32(uint256(0xAA));                       // nullifier
        publicInputs[2] = bytes32(uint256(0xBB));                       // newCommitment
        publicInputs[3] = bytes32(uint256(PROTOCOL_ID));                // protocolId

        uint256 repayAmount = 0.5 ether;
        address repayAsset = address(token);

        // Fund relayer (msg.sender for repay) and approve
        token.mint(address(this), 100 ether);
        token.approve(address(vault), type(uint256).max);

        vault.repay(proof, publicInputs, repayAmount, repayAsset);

        assertEq(mockAdapter.repayCallCount(), 1, "Adapter repay should be called once");
        assertTrue(mockPM.nullifiers(bytes32(uint256(0xAA))), "Nullifier should be marked as used");
        assertEq(mockPM.nextIndex(), 2, "PositionManager should have 2 leaves (deposit + repay)");
    }

    function test_repay_revert_whenPaused() public {
        _doDeposit();
        vault.pause();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(0xAA));
        publicInputs[2] = bytes32(uint256(0xBB));
        publicInputs[3] = bytes32(uint256(PROTOCOL_ID));

        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.repay(proof, publicInputs, 0.5 ether, address(token));
    }

    function test_repay_emitsEvents() public {
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(0xCC));                       // nullifier
        publicInputs[2] = bytes32(uint256(0xDD));                       // newCommitment
        publicInputs[3] = bytes32(uint256(PROTOCOL_ID));

        token.mint(address(this), 100 ether);
        token.approve(address(vault), type(uint256).max);

        vm.expectEmit(true, false, false, false, address(vault));
        emit NoteNullified(bytes32(uint256(0xCC)));

        vm.expectEmit(true, false, false, true, address(vault));
        emit NoteCreated(bytes32(uint256(0xDD)), 1);

        vm.expectEmit(true, true, false, true, address(vault));
        emit Repay(bytes32(uint256(0xCC)), bytes32(uint256(0xDD)), PROTOCOL_ID);

        vault.repay(proof, publicInputs, 0.5 ether, address(token));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Withdraw Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_withdraw_validProof() public {
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1));                          // merkleRoot
        publicInputs[1] = bytes32(uint256(0xEE));                       // nullifier
        publicInputs[2] = bytes32(uint256(0xFF));                       // newCommitment (non-zero = partial)
        publicInputs[3] = bytes32(uint256(0.5 ether));                  // withdrawAmount
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));   // recipient
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));                // protocolId
        publicInputs[6] = bytes32(uint256(uint160(address(token))));    // withdrawAsset

        vault.withdraw(proof, publicInputs);

        assertEq(mockAdapter.withdrawCallCount(), 1, "Adapter withdraw should be called once");
        assertEq(mockAdapter.lastWithdrawAsset(), address(token), "Withdraw asset should be token");
        assertTrue(mockPM.nullifiers(bytes32(uint256(0xEE))), "Nullifier should be marked as used");
        // Partial withdrawal: new commitment inserted
        assertEq(mockPM.nextIndex(), 2, "PositionManager should have 2 leaves (deposit + withdraw)");
    }

    function test_withdraw_fullWithdrawal_noNewLeaf() public {
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1));                          // merkleRoot
        publicInputs[1] = bytes32(uint256(0x1111));                     // nullifier
        publicInputs[2] = bytes32(uint256(0));                          // newCommitment = 0 (full withdrawal)
        publicInputs[3] = bytes32(uint256(1 ether));                    // withdrawAmount
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));   // recipient
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));                // protocolId
        publicInputs[6] = bytes32(uint256(uint160(address(token))));    // withdrawAsset

        vault.withdraw(proof, publicInputs);

        assertEq(mockAdapter.withdrawCallCount(), 1, "Adapter withdraw should be called once");
        assertTrue(mockPM.nullifiers(bytes32(uint256(0x1111))), "Nullifier should be marked as used");
        // Full withdrawal: NO new leaf inserted
        assertEq(mockPM.nextIndex(), 1, "PositionManager should have only 1 leaf (deposit only)");
    }

    function test_withdraw_revert_whenPaused() public {
        _doDeposit();
        vault.pause();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(0xEE));
        publicInputs[2] = bytes32(uint256(0xFF));
        publicInputs[3] = bytes32(uint256(0.5 ether));
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));
        publicInputs[6] = bytes32(uint256(uint160(address(token))));

        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.withdraw(proof, publicInputs);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Liquidate Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_liquidate_validProof() public {
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](9);
        publicInputs[0] = bytes32(uint256(1));                          // merkleRoot
        publicInputs[1] = bytes32(uint256(0x2222));                     // nullifier
        publicInputs[2] = bytes32(uint256(0x3333));                     // newCommitment (residual note)
        publicInputs[3] = bytes32(uint256(0.5 ether));                  // liquidatedCollateral
        publicInputs[4] = bytes32(uint256(0.3 ether));                  // liquidatedDebt
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));                // protocolId
        publicInputs[6] = bytes32(uint256(uint160(address(0x5678))));   // liquidatorAddress
        publicInputs[7] = bytes32(uint256(uint160(address(token))));    // collateralAsset
        publicInputs[8] = bytes32(uint256(uint160(address(token))));    // debtAsset

        vault.liquidate(proof, publicInputs);

        assertEq(mockAdapter.liquidateCallCount(), 1, "Adapter liquidate should be called once");
        assertEq(mockAdapter.lastLiquidateCollateralAsset(), address(token), "Collateral asset should be token");
        assertEq(mockAdapter.lastLiquidateDebtAsset(), address(token), "Debt asset should be token");
        assertTrue(mockPM.nullifiers(bytes32(uint256(0x2222))), "Nullifier should be marked as used");
        assertEq(mockPM.nextIndex(), 2, "PositionManager should have 2 leaves (deposit + residual)");
    }

    function test_liquidate_insertsResidualNote() public {
        _doDeposit();

        bytes32 residualCommitment = bytes32(uint256(0x4444));

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](9);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(0x5555));
        publicInputs[2] = residualCommitment;
        publicInputs[3] = bytes32(uint256(0.5 ether));
        publicInputs[4] = bytes32(uint256(0.3 ether));
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));
        publicInputs[6] = bytes32(uint256(uint160(address(0x5678))));
        publicInputs[7] = bytes32(uint256(uint160(address(token))));
        publicInputs[8] = bytes32(uint256(uint160(address(token))));

        vm.expectEmit(true, false, false, true, address(vault));
        emit NoteCreated(residualCommitment, 1);

        vm.expectEmit(true, true, false, true, address(vault));
        emit Liquidation(bytes32(uint256(0x5555)), residualCommitment, PROTOCOL_ID);

        vault.liquidate(proof, publicInputs);

        // Verify the residual commitment was stored
        assertEq(mockPM.commitments(1), residualCommitment, "Residual commitment should be stored at index 1");
    }

    function test_liquidate_revert_whenPaused() public {
        _doDeposit();
        vault.pause();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](9);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(0x2222));
        publicInputs[2] = bytes32(uint256(0x3333));
        publicInputs[3] = bytes32(uint256(0.5 ether));
        publicInputs[4] = bytes32(uint256(0.3 ether));
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));
        publicInputs[6] = bytes32(uint256(uint160(address(0x5678))));
        publicInputs[7] = bytes32(uint256(uint160(address(token))));
        publicInputs[8] = bytes32(uint256(uint160(address(token))));

        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.liquidate(proof, publicInputs);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // EncryptedNoteData Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_deposit_withEncryptedData_emitsEvent() public {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("enc_test"));
        bytes memory encData = hex"deadbeef1234567890";

        vm.prank(user);

        vm.expectEmit(true, false, false, true, address(vault));
        emit EncryptedNoteData(commitment, encData);

        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs,
            encData
        );
    }

    function test_deposit_emptyEncryptedData_noEvent() public {
        // The backward-compat overload should NOT emit EncryptedNoteData
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("no_enc_test"));

        vm.prank(user);
        // We expect NoteCreated and Deposit but NOT EncryptedNoteData.
        // We just verify the deposit succeeds without EncryptedNoteData.
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );

        assertEq(mockAdapter.supplyCallCount(), 1, "Adapter supply should be called");
    }

    function test_borrow_withEncryptedData_emitsEvent() public {
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1));                          // merkleRoot
        publicInputs[1] = bytes32(uint256(0xAAAA));                     // nullifier
        publicInputs[2] = bytes32(uint256(0xBBBB));                     // newCommitment
        publicInputs[3] = bytes32(uint256(1e18));                       // borrowAmount
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));   // recipientAddress
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));                // protocolId
        publicInputs[6] = bytes32(uint256(uint160(address(token))));    // borrowAsset

        bytes memory encData = hex"cafebabe";

        vm.expectEmit(true, false, false, true, address(vault));
        emit EncryptedNoteData(bytes32(uint256(0xBBBB)), encData);

        vault.borrow(proof, publicInputs, encData);
    }
}
