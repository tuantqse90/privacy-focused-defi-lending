// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../../src/PoseidonT3.sol";

/// @title PoseidonT3Test
/// @notice Tests the PoseidonT3 library against known test vectors from circomlibjs.
contract PoseidonT3Test is Test {
    /// @notice Poseidon(0, 0) should match the reference vector.
    function test_hash_zero_zero() public pure {
        uint256 result = PoseidonT3.hash(0, 0);
        assertEq(result, 0x2098f5fb9e239eab3ceac3f27b81e481dc3124d55ffed523a839ee8446b64864);
    }

    /// @notice Poseidon(1, 2) should match the reference vector.
    function test_hash_one_two() public pure {
        uint256 result = PoseidonT3.hash(1, 2);
        assertEq(result, 0x115cc0f5e7d690413df64c6b9662e9cf2a3617f2743245519e19607a4417189a);
    }

    /// @notice Poseidon is not commutative: hash(0,1) != hash(1,0).
    function test_hash_order_matters() public pure {
        uint256 ab = PoseidonT3.hash(0, 1);
        uint256 ba = PoseidonT3.hash(1, 0);
        assertTrue(ab != ba);
        assertEq(ab, 0x1bd20834f5de9830c643778a2e88a3a1363c8b9ac083d36d75bf87c49953e65e);
        assertEq(ba, 0x28bb28a2c7566e896a177dc7328d4298d197973bcac177fb8291984a1cc43b7f);
    }

    /// @notice Poseidon with large field element inputs should match the reference vector.
    function test_hash_large_values() public pure {
        uint256 result = PoseidonT3.hash(
            0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef,
            0xfedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321
        );
        assertEq(result, 0x182df58559d4b315110c308f1a2378f70884af56f13e77df25c99999e4b6b779);
    }

    /// @notice The hash output should always be less than the BN254 field prime.
    function test_hash_output_within_field() public pure {
        uint256 result = PoseidonT3.hash(42, 99);
        assertTrue(result < 21888242871839275222246405745257275088548364400416034343698204186575808495617);
    }

    /// @notice Hashing the same value with itself should produce a deterministic result.
    function test_hash_deterministic() public pure {
        uint256 a = PoseidonT3.hash(123, 456);
        uint256 b = PoseidonT3.hash(123, 456);
        assertEq(a, b);
    }
}
