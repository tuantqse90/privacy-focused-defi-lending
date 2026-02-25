// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {IAggregatorV3} from "../../src/interfaces/IAggregatorV3.sol";

/// @title MockChainlinkAggregator
/// @notice Mock Chainlink price feed for testing oracle integration.
contract MockChainlinkAggregator is IAggregatorV3 {
    int256 private _price;
    uint8 private _decimals;
    uint256 private _updatedAt;
    uint80 private _roundId;

    constructor(int256 price_, uint8 decimals_) {
        _price = price_;
        _decimals = decimals_;
        _updatedAt = block.timestamp;
        _roundId = 1;
    }

    function setPrice(int256 price_) external {
        _price = price_;
        _roundId++;
        _updatedAt = block.timestamp;
    }

    function setUpdatedAt(uint256 updatedAt_) external {
        _updatedAt = updatedAt_;
    }

    function decimals() external view override returns (uint8) {
        return _decimals;
    }

    function latestRoundData()
        external
        view
        override
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        return (_roundId, _price, _updatedAt, _updatedAt, _roundId);
    }
}
