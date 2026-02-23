// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ILendingAdapter} from "../../src/interfaces/ILendingAdapter.sol";

/// @title MockLendingAdapter
/// @notice Mock implementation of ILendingAdapter for testing purposes.
/// @dev Tracks all call parameters in public state variables for assertion in tests.
///      Returns success for all operations without interacting with any real protocol.
contract MockLendingAdapter is ILendingAdapter {
    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for supply()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last supply() call.
    address public lastSupplyAsset;

    /// @notice The amount from the last supply() call.
    uint256 public lastSupplyAmount;

    /// @notice The total number of supply() calls made.
    uint256 public supplyCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for borrow()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last borrow() call.
    address public lastBorrowAsset;

    /// @notice The amount from the last borrow() call.
    uint256 public lastBorrowAmount;

    /// @notice The recipient address from the last borrow() call.
    address public lastBorrowRecipient;

    /// @notice The total number of borrow() calls made.
    uint256 public borrowCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for repay()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last repay() call.
    address public lastRepayAsset;

    /// @notice The amount from the last repay() call.
    uint256 public lastRepayAmount;

    /// @notice The total number of repay() calls made.
    uint256 public repayCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for withdraw()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last withdraw() call.
    address public lastWithdrawAsset;

    /// @notice The amount from the last withdraw() call.
    uint256 public lastWithdrawAmount;

    /// @notice The recipient address from the last withdraw() call.
    address public lastWithdrawRecipient;

    /// @notice The total number of withdraw() calls made.
    uint256 public withdrawCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for liquidate()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The collateral asset address from the last liquidate() call.
    address public lastLiquidateCollateralAsset;

    /// @notice The debt asset address from the last liquidate() call.
    address public lastLiquidateDebtAsset;

    /// @notice The debt amount from the last liquidate() call.
    uint256 public lastLiquidateDebtAmount;

    /// @notice The borrower address from the last liquidate() call.
    address public lastLiquidateBorrower;

    /// @notice The total number of liquidate() calls made.
    uint256 public liquidateCallCount;

    /// @notice The collateral seized value to return from liquidate().
    uint256 public mockCollateralSeized;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the MockLendingAdapter with a default collateral seized value.
    constructor() {
        mockCollateralSeized = 1e18; // Default: return 1 token worth of collateral
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Lending Operations
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    /// @dev Records call parameters in state. Does not perform any real token transfers.
    function supply(address asset, uint256 amount) external override {
        lastSupplyAsset = asset;
        lastSupplyAmount = amount;
        supplyCallCount++;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Records call parameters in state. Does not perform any real token transfers.
    function borrow(address asset, uint256 amount, address recipient) external override {
        lastBorrowAsset = asset;
        lastBorrowAmount = amount;
        lastBorrowRecipient = recipient;
        borrowCallCount++;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Records call parameters in state. Does not perform any real token transfers.
    function repay(address asset, uint256 amount) external override {
        lastRepayAsset = asset;
        lastRepayAmount = amount;
        repayCallCount++;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Records call parameters in state. Does not perform any real token transfers.
    function withdraw(address asset, uint256 amount, address recipient) external override {
        lastWithdrawAsset = asset;
        lastWithdrawAmount = amount;
        lastWithdrawRecipient = recipient;
        withdrawCallCount++;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Records call parameters in state and returns the mock collateral seized value.
    function liquidate(
        address collateralAsset,
        address debtAsset,
        uint256 debtAmount,
        address borrower
    ) external override returns (uint256 collateralSeized) {
        lastLiquidateCollateralAsset = collateralAsset;
        lastLiquidateDebtAsset = debtAsset;
        lastLiquidateDebtAmount = debtAmount;
        lastLiquidateBorrower = borrower;
        liquidateCallCount++;

        return mockCollateralSeized;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Oracle & Risk Parameters
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    /// @dev Returns a fixed price of 1e18 for all assets.
    function getOraclePrice(address /* asset */) external pure override returns (uint256) {
        return 1e18;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Returns 8250 (82.5%) for all assets.
    function getLiquidationThreshold(address /* asset */) external pure override returns (uint256) {
        return 8250;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Returns 500 (5%) for all assets.
    function getLiquidationBonus(address /* asset */) external pure override returns (uint256) {
        return 500;
    }

    /// @inheritdoc ILendingAdapter
    /// @dev Returns 5000 (50%).
    function getCloseFactor() external pure override returns (uint256) {
        return 5000;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Metadata
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc ILendingAdapter
    function protocolName() external pure override returns (string memory) {
        return "MockProtocol";
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Test Helpers
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Sets the mock collateral seized value returned by liquidate().
    /// @param amount The collateral seized value to return.
    function setMockCollateralSeized(uint256 amount) external {
        mockCollateralSeized = amount;
    }
}
