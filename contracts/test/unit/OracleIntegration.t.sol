// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Test} from "forge-std/Test.sol";
import {MorphoAdapter} from "../../src/adapters/MorphoAdapter.sol";
import {ZKVerifier} from "../../src/ZKVerifier.sol";
import {MockChainlinkAggregator} from "../mocks/MockChainlinkAggregator.sol";

contract OracleIntegrationTest is Test {
    MorphoAdapter public adapter;
    MockChainlinkAggregator public ethFeed;
    MockChainlinkAggregator public usdcFeed;
    address public vault;
    address public morpho;
    address public weth;
    address public usdc;
    address public owner;

    function setUp() public {
        owner = address(this);
        vault = makeAddr("vault");
        morpho = makeAddr("morpho");
        weth = makeAddr("weth");
        usdc = makeAddr("usdc");

        adapter = new MorphoAdapter(vault, morpho);

        // ETH/USD: 8 decimals, $2000
        ethFeed = new MockChainlinkAggregator(2000e8, 8);
        // USDC/USD: 8 decimals, $1
        usdcFeed = new MockChainlinkAggregator(1e8, 8);

        adapter.setOracle(weth, address(ethFeed));
        adapter.setOracle(usdc, address(usdcFeed));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Oracle price tests
    // ─────────────────────────────────────────────────────────────────────────

    function test_getOraclePrice_returnsScaledPrice() public view {
        // 8-decimal feed ($2000 * 1e8) should scale to 18 decimals: $2000 * 1e18
        uint256 price = adapter.getOraclePrice(weth);
        assertEq(price, 2000e18, "ETH price should be 2000e18");
    }

    function test_getOraclePrice_18DecimalFeed() public {
        // Create an 18-decimal feed → should pass through without scaling
        MockChainlinkAggregator feed18 = new MockChainlinkAggregator(2000e18, 18);
        address asset18 = makeAddr("asset18");
        adapter.setOracle(asset18, address(feed18));

        uint256 price = adapter.getOraclePrice(asset18);
        assertEq(price, 2000e18, "18-decimal feed should pass through");
    }

    function test_getOraclePrice_revertsOracleNotSet() public {
        address unknown = makeAddr("unknown");
        vm.expectRevert(abi.encodeWithSelector(MorphoAdapter.OracleNotSet.selector, unknown));
        adapter.getOraclePrice(unknown);
    }

    function test_getOraclePrice_revertsStalePrice() public {
        // Advance time beyond maxPriceAge (default 3600s)
        vm.warp(block.timestamp + 3601);

        vm.expectRevert(
            abi.encodeWithSelector(MorphoAdapter.StaleOraclePrice.selector, weth, block.timestamp - 3601)
        );
        adapter.getOraclePrice(weth);
    }

    function test_getOraclePrice_revertsNegativePrice() public {
        ethFeed.setPrice(-1);

        vm.expectRevert(abi.encodeWithSelector(MorphoAdapter.InvalidOraclePrice.selector, weth, int256(-1)));
        adapter.getOraclePrice(weth);
    }

    function test_getOraclePrice_revertsZeroPrice() public {
        ethFeed.setPrice(0);

        vm.expectRevert(abi.encodeWithSelector(MorphoAdapter.InvalidOraclePrice.selector, weth, int256(0)));
        adapter.getOraclePrice(weth);
    }

    function test_setOracle_onlyOwner() public {
        address notOwner = makeAddr("notOwner");
        vm.prank(notOwner);
        vm.expectRevert(MorphoAdapter.OnlyOwner.selector);
        adapter.setOracle(weth, address(ethFeed));
    }

    function test_setMaxPriceAge_onlyOwner() public {
        address notOwner = makeAddr("notOwner");
        vm.prank(notOwner);
        vm.expectRevert(MorphoAdapter.OnlyOwner.selector);
        adapter.setMaxPriceAge(7200);
    }

    function test_setMaxPriceAge_updatesValue() public {
        assertEq(adapter.maxPriceAge(), 3600, "Default should be 3600");
        adapter.setMaxPriceAge(7200);
        assertEq(adapter.maxPriceAge(), 7200, "Should be updated to 7200");
    }

    function test_getOraclePrice_multipleAssets() public view {
        uint256 ethPrice = adapter.getOraclePrice(weth);
        uint256 usdcPrice = adapter.getOraclePrice(usdc);

        assertEq(ethPrice, 2000e18, "ETH should be $2000");
        assertEq(usdcPrice, 1e18, "USDC should be $1");
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// ZKVerifier allCircuitVerifiersSet() tests
// ─────────────────────────────────────────────────────────────────────────────

contract ZKVerifierEnforcementTest is Test {
    ZKVerifier public verifier;
    address public owner;

    function setUp() public {
        owner = address(this);
        verifier = new ZKVerifier(owner);
    }

    function test_allCircuitVerifiersSet_returnsFalseInitially() public view {
        assertFalse(verifier.allCircuitVerifiersSet(), "Should be false with no verifiers set");
    }

    function test_allCircuitVerifiersSet_returnsTrueAfterAllSet() public {
        for (uint256 i = 0; i < verifier.NUM_CIRCUITS(); i++) {
            verifier.setCircuitVerifier(i, makeAddr(string(abi.encodePacked("verifier", i))));
        }
        assertTrue(verifier.allCircuitVerifiersSet(), "Should be true after all verifiers set");
    }
}
