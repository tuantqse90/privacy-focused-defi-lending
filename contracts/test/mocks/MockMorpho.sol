// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IMorpho} from "../../src/interfaces/IMorpho.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title MockMorpho
/// @notice Mock implementation of the IMorpho interface for testing purposes.
/// @dev Simulates Morpho V2 behavior using simple ERC-20 transfers. Tracks all call
///      parameters in public state variables for assertion in tests. The contract must
///      hold sufficient token balances for borrow() and withdraw() to succeed.
contract MockMorpho is IMorpho {
    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when a token transfer fails.
    error TransferFailed();

    /// @notice Thrown when the contract has insufficient balance for an outbound transfer.
    error InsufficientBalance();

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for supply()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last supply() call.
    address public lastSupplyAsset;

    /// @notice The amount from the last supply() call.
    uint256 public lastSupplyAmount;

    /// @notice The onBehalf address from the last supply() call.
    address public lastSupplyOnBehalf;

    /// @notice The total number of supply() calls made.
    uint256 public supplyCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for borrow()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last borrow() call.
    address public lastBorrowAsset;

    /// @notice The amount from the last borrow() call.
    uint256 public lastBorrowAmount;

    /// @notice The onBehalf address from the last borrow() call.
    address public lastBorrowOnBehalf;

    /// @notice The receiver address from the last borrow() call.
    address public lastBorrowReceiver;

    /// @notice The total number of borrow() calls made.
    uint256 public borrowCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for repay()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last repay() call.
    address public lastRepayAsset;

    /// @notice The amount from the last repay() call.
    uint256 public lastRepayAmount;

    /// @notice The onBehalf address from the last repay() call.
    address public lastRepayOnBehalf;

    /// @notice The total number of repay() calls made.
    uint256 public repayCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for withdraw()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The asset address from the last withdraw() call.
    address public lastWithdrawAsset;

    /// @notice The amount from the last withdraw() call.
    uint256 public lastWithdrawAmount;

    /// @notice The onBehalf address from the last withdraw() call.
    address public lastWithdrawOnBehalf;

    /// @notice The receiver address from the last withdraw() call.
    address public lastWithdrawReceiver;

    /// @notice The total number of withdraw() calls made.
    uint256 public withdrawCallCount;

    // ──────────────────────────────────────────────────────────────────────────
    // State: Last call tracking for liquidate()
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The borrower address from the last liquidate() call.
    address public lastLiquidateBorrower;

    /// @notice The collateral asset address from the last liquidate() call.
    address public lastLiquidateCollateralAsset;

    /// @notice The debt asset address from the last liquidate() call.
    address public lastLiquidateDebtAsset;

    /// @notice The debt amount from the last liquidate() call.
    uint256 public lastLiquidateDebtAmount;

    /// @notice The total number of liquidate() calls made.
    uint256 public liquidateCallCount;

    /// @notice The fixed collateral seized value to return from liquidate().
    uint256 public mockCollateralSeized;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the MockMorpho with a default collateral seized value.
    constructor() {
        mockCollateralSeized = 1e18;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // IMorpho Implementation
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc IMorpho
    /// @dev Transfers tokens from msg.sender to this contract to simulate a supply.
    function supply(
        address asset,
        uint256 amount,
        address onBehalf,
        bytes calldata /* data */
    ) external override {
        lastSupplyAsset = asset;
        lastSupplyAmount = amount;
        lastSupplyOnBehalf = onBehalf;
        supplyCallCount++;

        bool success = IERC20(asset).transferFrom(msg.sender, address(this), amount);
        if (!success) revert TransferFailed();
    }

    /// @inheritdoc IMorpho
    /// @dev Transfers tokens from this contract to the receiver. The contract must hold
    ///      sufficient balance (pre-mint tokens to the mock before calling).
    function borrow(
        address asset,
        uint256 amount,
        address onBehalf,
        address receiver
    ) external override {
        lastBorrowAsset = asset;
        lastBorrowAmount = amount;
        lastBorrowOnBehalf = onBehalf;
        lastBorrowReceiver = receiver;
        borrowCallCount++;

        uint256 balance = IERC20(asset).balanceOf(address(this));
        if (balance < amount) revert InsufficientBalance();

        bool success = IERC20(asset).transfer(receiver, amount);
        if (!success) revert TransferFailed();
    }

    /// @inheritdoc IMorpho
    /// @dev Transfers tokens from msg.sender to this contract to simulate a repayment.
    function repay(
        address asset,
        uint256 amount,
        address onBehalf,
        bytes calldata /* data */
    ) external override {
        lastRepayAsset = asset;
        lastRepayAmount = amount;
        lastRepayOnBehalf = onBehalf;
        repayCallCount++;

        bool success = IERC20(asset).transferFrom(msg.sender, address(this), amount);
        if (!success) revert TransferFailed();
    }

    /// @inheritdoc IMorpho
    /// @dev Transfers tokens from this contract to the receiver. The contract must hold
    ///      sufficient balance (pre-mint tokens to the mock before calling).
    function withdraw(
        address asset,
        uint256 amount,
        address onBehalf,
        address receiver
    ) external override {
        lastWithdrawAsset = asset;
        lastWithdrawAmount = amount;
        lastWithdrawOnBehalf = onBehalf;
        lastWithdrawReceiver = receiver;
        withdrawCallCount++;

        uint256 balance = IERC20(asset).balanceOf(address(this));
        if (balance < amount) revert InsufficientBalance();

        bool success = IERC20(asset).transfer(receiver, amount);
        if (!success) revert TransferFailed();
    }

    /// @inheritdoc IMorpho
    /// @dev Returns a fixed mockCollateralSeized value. Does not perform actual token transfers.
    function liquidate(
        address borrower,
        address collateralAsset,
        address debtAsset,
        uint256 debtAmount
    ) external override returns (uint256 collateralSeized) {
        lastLiquidateBorrower = borrower;
        lastLiquidateCollateralAsset = collateralAsset;
        lastLiquidateDebtAsset = debtAsset;
        lastLiquidateDebtAmount = debtAmount;
        liquidateCallCount++;

        return mockCollateralSeized;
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
