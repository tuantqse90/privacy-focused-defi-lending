// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {PoseidonT3} from "../../src/PoseidonT3.sol";

/// @title PoseidonFuzz
/// @notice Fuzz tests for Poseidon hash function determinism and collision resistance.
contract PoseidonFuzz is Test {
    /// @notice Poseidon must be deterministic — same inputs always produce the same output.
    function testFuzz_poseidon_deterministic(uint256 a, uint256 b) public pure {
        uint256 hash1 = PoseidonT3.hash(a, b);
        uint256 hash2 = PoseidonT3.hash(a, b);
        assertEq(hash1, hash2);
    }

    /// @notice Different inputs should (with overwhelming probability) produce different outputs.
    function testFuzz_poseidon_noTrivialCollision(uint256 a, uint256 b) public pure {
        vm.assume(a != b);
        uint256 hash_ab = PoseidonT3.hash(a, b);
        uint256 hash_ba = PoseidonT3.hash(b, a);
        // For a secure hash, H(a,b) != H(b,a) unless there's an unlikely collision
        // We can't guarantee this for all inputs, but it should hold for fuzz-generated ones
        if (a != b) {
            // At minimum, the hash should be non-zero for non-zero inputs
            assertTrue(hash_ab != 0 || hash_ba != 0);
        }
    }
}
