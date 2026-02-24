// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/LiquidationKeyRegistry.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract LiquidationKeyRegistryTest is Test {
    event LiquidationKeyUpdated(bytes newKey, uint256 version);

    LiquidationKeyRegistry registry;
    address owner = address(this);

    // A sample compressed secp256k1 public key (33 bytes)
    bytes constant SAMPLE_KEY = hex"02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5";
    bytes constant SAMPLE_KEY_2 = hex"03fff97bd5755eeea420453a14355235d382f6472f8568a18b2f057a1460297556";

    function setUp() public {
        registry = new LiquidationKeyRegistry(owner);
    }

    function test_initialState() public view {
        bytes memory key = registry.getLiquidationKey();
        assertEq(key.length, 0, "Initial key should be empty");
        assertEq(registry.keyVersion(), 0, "Initial version should be 0");
    }

    function test_setLiquidationKey_success() public {
        registry.setLiquidationKey(SAMPLE_KEY);

        bytes memory storedKey = registry.getLiquidationKey();
        assertEq(storedKey, SAMPLE_KEY, "Stored key should match");
        assertEq(registry.keyVersion(), 1, "Version should be 1");
    }

    function test_setLiquidationKey_emitsEvent() public {
        vm.expectEmit(false, false, false, true, address(registry));
        emit LiquidationKeyUpdated(SAMPLE_KEY, 1);

        registry.setLiquidationKey(SAMPLE_KEY);
    }

    function test_setLiquidationKey_incrementsVersion() public {
        registry.setLiquidationKey(SAMPLE_KEY);
        assertEq(registry.keyVersion(), 1);

        registry.setLiquidationKey(SAMPLE_KEY_2);
        assertEq(registry.keyVersion(), 2);

        bytes memory storedKey = registry.getLiquidationKey();
        assertEq(storedKey, SAMPLE_KEY_2, "Should store the latest key");
    }

    function test_setLiquidationKey_onlyOwner() public {
        address nonOwner = address(0xBAD);

        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                Ownable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        registry.setLiquidationKey(SAMPLE_KEY);
    }

    function test_setLiquidationKey_emptyKey_reverts() public {
        vm.expectRevert(LiquidationKeyRegistry.EmptyKey.selector);
        registry.setLiquidationKey("");
    }
}
