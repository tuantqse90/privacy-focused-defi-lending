// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {PausableUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {PrivacyVaultV2Mock} from "../mocks/PrivacyVaultV2Mock.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockPositionManager} from "../mocks/MockPositionManager.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";
import {IPositionManager} from "../../src/interfaces/IPositionManager.sol";

contract PrivacyVaultUpgradeableTest is Test {
    event NoteCreated(bytes32 indexed commitment, uint256 leafIndex);
    event Deposit(bytes32 indexed commitment, address indexed asset, uint256 protocolId);
    event NoteNullified(bytes32 indexed nullifier);
    event Borrow(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event EncryptedNoteData(bytes32 indexed commitment, bytes encryptedData);
    event DenominationUpdated(address indexed asset, uint256 indexed amount, bool allowed);

    PrivacyVaultUpgradeable vault;
    PrivacyVaultUpgradeable vaultImpl;
    MockZKVerifier mockVerifier;
    MockPositionManager mockPM;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    address owner = address(this);
    address user = address(0x1);
    address relayerAddr = address(0x2);
    address guardian = address(0x3);
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockPM = new MockPositionManager();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        // Deploy implementation
        vaultImpl = new PrivacyVaultUpgradeable();

        // Deploy proxy with initialize calldata
        bytes memory initData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(mockPM), relayerAddr, owner)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(vaultImpl), initData);
        vault = PrivacyVaultUpgradeable(address(proxy));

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
    // Initialization Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_initialize_setsState() public view {
        assertEq(vault.zkVerifier(), address(mockVerifier));
        assertEq(address(vault.positionManager()), address(mockPM));
        assertEq(vault.relayerContract(), relayerAddr);
        assertEq(vault.owner(), owner);
    }

    function test_initialize_revert_doubleInit() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        vault.initialize(address(0x1), address(0x2), address(0x3), address(0x4));
    }

    function test_implementation_locked() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        vaultImpl.initialize(address(0x1), address(0x2), address(0x3), address(0x4));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Operation Tests (via proxy)
    // ──────────────────────────────────────────────────────────────────────────

    function test_deposit_validProof() public {
        _doDeposit();
        assertEq(mockAdapter.supplyCallCount(), 1);
        assertEq(mockPM.nextIndex(), 1);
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
        vm.expectRevert(PrivacyVaultUpgradeable.InvalidDenomination.selector);
        vault.deposit(
            commitment,
            invalidAmount,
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

    function test_borrow_validProof() public {
        _doDeposit();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(0xDEAD));
        publicInputs[2] = bytes32(uint256(0xBEEF));
        publicInputs[3] = bytes32(uint256(1e18));
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));
        publicInputs[6] = bytes32(uint256(uint160(address(token))));

        vault.borrow(proof, publicInputs);
        assertEq(mockAdapter.borrowCallCount(), 1);
        assertEq(mockAdapter.lastBorrowAsset(), address(token));
        assertTrue(mockPM.nullifiers(bytes32(uint256(0xDEAD))));
        assertEq(mockPM.nextIndex(), 2);
    }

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

    // ──────────────────────────────────────────────────────────────────────────
    // Pause Guardian Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_pauseGuardian_canPause() public {
        vault.setPauseGuardian(guardian);

        vm.prank(guardian);
        vault.pause();
        assertTrue(vault.paused());
    }

    function test_pauseGuardian_cannotUnpause() public {
        vault.setPauseGuardian(guardian);

        vm.prank(guardian);
        vault.pause();

        vm.prank(guardian);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                guardian
            )
        );
        vault.unpause();
    }

    function test_pause_revert_unauthorized() public {
        address rando = address(0xBAD);
        vm.prank(rando);
        vm.expectRevert(PrivacyVaultUpgradeable.OnlyPauseGuardianOrOwner.selector);
        vault.pause();
    }

    function test_owner_canPause() public {
        vault.pause();
        assertTrue(vault.paused());
        vault.unpause();
        assertFalse(vault.paused());
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Upgrade Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_upgrade_preservesState() public {
        // Setup state
        _doDeposit();
        assertEq(mockAdapter.supplyCallCount(), 1);

        // Upgrade to V2
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();
        vault.upgradeToAndCall(address(v2Impl), "");

        // State preserved after upgrade
        PrivacyVaultV2Mock v2 = PrivacyVaultV2Mock(address(vault));
        assertEq(v2.zkVerifier(), address(mockVerifier));
        assertEq(address(v2.positionManager()), address(mockPM));
        assertEq(v2.owner(), owner);
        assertEq(v2.version(), 2);
    }

    function test_upgrade_revert_unauthorized() public {
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();

        address nonOwner = address(0xBAD);
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        vault.upgradeToAndCall(address(v2Impl), "");
    }

    function test_upgrade_newFunctionality() public {
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();
        vault.upgradeToAndCall(address(v2Impl), "");

        PrivacyVaultV2Mock v2 = PrivacyVaultV2Mock(address(vault));
        v2.setNewV2Variable(42);
        assertEq(v2.newV2Variable(), 42);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_registerAdapter_onlyOwner() public {
        address nonOwner = address(0xBAD);
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        vault.registerAdapter(1, address(mockAdapter));
    }

    function test_pause_unpause_cycle() public {
        vault.pause();

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("test_commitment"));

        vm.prank(user);
        vm.expectRevert(PausableUpgradeable.EnforcedPause.selector);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );

        vault.unpause();

        vm.prank(user);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );
        assertEq(mockAdapter.supplyCallCount(), 1);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Denomination Tests (proxy)
    // ──────────────────────────────────────────────────────────────────────────

    function test_setDenominations_batch_proxy() public {
        uint256[] memory amounts = new uint256[](4);
        amounts[0] = 0.1 ether;
        amounts[1] = 1 ether;
        amounts[2] = 10 ether;
        amounts[3] = 100 ether;

        vm.expectEmit(true, true, false, true, address(vault));
        emit DenominationUpdated(address(token), 0.1 ether, true);

        vault.setAllowedDenominations(address(token), amounts, true);

        assertTrue(vault.allowedDenominations(address(token), 0.1 ether));
        assertTrue(vault.allowedDenominations(address(token), 1 ether));
        assertTrue(vault.allowedDenominations(address(token), 10 ether));
        assertTrue(vault.allowedDenominations(address(token), 100 ether));
        assertFalse(vault.allowedDenominations(address(token), 5 ether));
    }

    function test_depositCount_proxy() public {
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 0);

        _doDeposit();
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 1);

        // Second deposit with different commitment
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));
        bytes32 commitment2 = keccak256(abi.encodePacked("test_commitment_2"));

        vm.prank(user);
        vault.deposit(commitment2, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, proof, publicInputs);
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 2);
    }

    function test_depositCount_survives_upgrade() public {
        // Deposit to set counter
        _doDeposit();
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 1);

        // Upgrade to V2
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();
        vault.upgradeToAndCall(address(v2Impl), "");

        // Counter persists after upgrade
        PrivacyVaultV2Mock v2 = PrivacyVaultV2Mock(address(vault));
        assertEq(v2.depositCount(address(token), DEPOSIT_AMOUNT), 1);
        assertEq(v2.version(), 2);
    }
}
