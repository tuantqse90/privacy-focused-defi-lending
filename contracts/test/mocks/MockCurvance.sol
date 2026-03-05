// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {ICToken, IDToken, IMarketManager} from "../../src/interfaces/ICurvance.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title MockCToken
/// @notice Mock ERC-4626-style cToken for testing the CurvanceAdapter.
contract MockCToken is ICToken {
    error TransferFailed();
    error InsufficientBalance();

    address public override asset;
    uint256 public depositCallCount;
    uint256 public lastDepositAmount;
    address public lastDepositReceiver;
    uint256 public withdrawCallCount;
    uint256 public lastWithdrawAmount;
    address public lastWithdrawReceiver;
    address public lastWithdrawOwner;

    constructor(address _asset) {
        asset = _asset;
    }

    function deposit(uint256 assets, address receiver) external override returns (uint256 shares) {
        lastDepositAmount = assets;
        lastDepositReceiver = receiver;
        depositCallCount++;

        // Pull underlying from caller (adapter)
        bool success = IERC20(asset).transferFrom(msg.sender, address(this), assets);
        if (!success) revert TransferFailed();

        return assets; // 1:1 share ratio for simplicity
    }

    function withdraw(uint256 assets, address receiver, address owner_) external override returns (uint256 shares) {
        lastWithdrawAmount = assets;
        lastWithdrawReceiver = receiver;
        lastWithdrawOwner = owner_;
        withdrawCallCount++;

        uint256 balance = IERC20(asset).balanceOf(address(this));
        if (balance < assets) revert InsufficientBalance();

        bool success = IERC20(asset).transfer(receiver, assets);
        if (!success) revert TransferFailed();

        return assets; // 1:1 share ratio
    }
}

/// @title MockDToken
/// @notice Mock dToken (debt market) for testing the CurvanceAdapter.
contract MockDToken is IDToken {
    error TransferFailed();
    error InsufficientBalance();

    address public override asset;
    uint256 public borrowCallCount;
    uint256 public lastBorrowAmount;
    address public lastBorrowReceiver;
    uint256 public repayCallCount;
    uint256 public lastRepayAmount;

    constructor(address _asset) {
        asset = _asset;
    }

    function borrow(uint256 amount, address receiver) external override {
        lastBorrowAmount = amount;
        lastBorrowReceiver = receiver;
        borrowCallCount++;

        uint256 balance = IERC20(asset).balanceOf(address(this));
        if (balance < amount) revert InsufficientBalance();

        bool success = IERC20(asset).transfer(receiver, amount);
        if (!success) revert TransferFailed();
    }

    function repay(uint256 amount) external override {
        lastRepayAmount = amount;
        repayCallCount++;

        bool success = IERC20(asset).transferFrom(msg.sender, address(this), amount);
        if (!success) revert TransferFailed();
    }
}

/// @title MockMarketManager
/// @notice Mock MarketManager for testing the CurvanceAdapter.
contract MockMarketManager is IMarketManager {
    uint256 public postCollateralCallCount;
    address public lastPostCollateralAccount;
    address public lastPostCollateralCToken;

    uint256 public liquidateCallCount;
    address public lastLiquidateBorrower;
    address public lastLiquidateDebtToken;
    address public lastLiquidateCollateralToken;
    uint256 public lastLiquidateDebtAmount;
    uint256 public mockCollateralSeized;

    constructor() {
        mockCollateralSeized = 1e18;
    }

    function postCollateral(address account, address cToken) external override {
        lastPostCollateralAccount = account;
        lastPostCollateralCToken = cToken;
        postCollateralCallCount++;
    }

    function liquidate(
        address borrower,
        address debtToken,
        address collateralToken,
        uint256 debtAmount
    ) external override returns (uint256 collateralSeized) {
        lastLiquidateBorrower = borrower;
        lastLiquidateDebtToken = debtToken;
        lastLiquidateCollateralToken = collateralToken;
        lastLiquidateDebtAmount = debtAmount;
        liquidateCallCount++;

        return mockCollateralSeized;
    }

    function setMockCollateralSeized(uint256 amount) external {
        mockCollateralSeized = amount;
    }
}
