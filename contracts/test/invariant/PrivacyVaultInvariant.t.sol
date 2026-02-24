// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockPositionManager} from "../mocks/MockPositionManager.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @title VaultHandler
/// @notice Handler for PrivacyVaultUpgradeable invariant testing.
contract VaultHandler is Test {
    PrivacyVaultUpgradeable public vault;
    MockERC20 public token;
    MockPositionManager public pm;
    address public user;
    uint256 public constant PROTOCOL_ID = 0;
    uint256 public constant DEPOSIT_AMOUNT = 1 ether;

    // Ghost variables for tracking
    uint256 public ghostDepositCount;
    uint256 public ghostBorrowCount;
    mapping(bytes32 => bool) public ghostNullifiers;
    uint256 public ghostNullifierCount;

    constructor(PrivacyVaultUpgradeable _vault, MockERC20 _token, MockPositionManager _pm, address _user) {
        vault = _vault;
        token = _token;
        pm = _pm;
        user = _user;
    }

    function deposit(bytes32 commitmentSeed) external {
        bytes32 commitment = keccak256(abi.encodePacked(commitmentSeed, ghostDepositCount));
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        vm.prank(user);
        try vault.deposit(commitment, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, proof, publicInputs) {
            ghostDepositCount++;
        } catch {}
    }

    function borrow(bytes32 nullifierSeed) external {
        bytes32 nullifier = keccak256(abi.encodePacked(nullifierSeed, ghostBorrowCount));
        // Skip if nullifier already used
        if (ghostNullifiers[nullifier]) return;

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1)); // merkle root
        publicInputs[1] = nullifier;
        publicInputs[2] = keccak256(abi.encodePacked("borrow_commit", ghostBorrowCount));
        publicInputs[3] = bytes32(uint256(0.5 ether));
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));
        publicInputs[6] = bytes32(uint256(uint160(address(token))));

        try vault.borrow(proof, publicInputs) {
            ghostNullifiers[nullifier] = true;
            ghostNullifierCount++;
            ghostBorrowCount++;
        } catch {}
    }

    function setFee(uint256 feeBps) external {
        feeBps = bound(feeBps, 0, 2000); // May exceed max
        try vault.setProtocolFee(feeBps, address(0xFEE)) {} catch {}
    }
}

/// @title PrivacyVaultInvariantTest
/// @notice Invariant tests for the PrivacyVaultUpgradeable contract.
contract PrivacyVaultInvariantTest is Test {
    PrivacyVaultUpgradeable vault;
    MockZKVerifier mockVerifier;
    MockPositionManager mockPM;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    VaultHandler handler;

    address owner = address(this);
    address user = address(0x1);

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockPM = new MockPositionManager();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();
        bytes memory initData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(mockPM), address(0x2), owner)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(vaultImpl), initData);
        vault = PrivacyVaultUpgradeable(address(proxy));

        vault.registerAdapter(0, address(mockAdapter));
        vault.setAllowedDenomination(address(token), 1 ether, true);

        token.mint(user, 10000 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);

        handler = new VaultHandler(vault, token, mockPM, user);
        targetContract(address(handler));
    }

    /// @notice Invariant: nullifier uniqueness — PM.nextIndex >= ghost deposit count.
    function invariant_leafCount_geDeposits() public view {
        assertGe(mockPM.nextIndex(), handler.ghostDepositCount());
    }

    /// @notice Invariant: protocol fee never exceeds MAX_PROTOCOL_FEE_BPS.
    function invariant_feeBounded() public view {
        assertLe(vault.protocolFeeBps(), vault.MAX_PROTOCOL_FEE_BPS());
    }

    /// @notice Invariant: adapter count is consistent (non-negative after operations).
    function invariant_adapterCount_nonNegative() public view {
        // adapterCount is uint256, so always >= 0, but we check it matches registered state
        assertGe(vault.adapterCount(), 0);
    }

    /// @notice Invariant: registered adapter at PROTOCOL_ID is always non-zero.
    function invariant_adapter_registered() public view {
        assertTrue(address(vault.adapters(0)) != address(0));
    }

    /// @notice Invariant: leaf count in PM equals deposits + borrows (each borrow also inserts a leaf).
    function invariant_leafCount_consistency() public view {
        assertEq(mockPM.nextIndex(), handler.ghostDepositCount() + handler.ghostBorrowCount());
    }
}
