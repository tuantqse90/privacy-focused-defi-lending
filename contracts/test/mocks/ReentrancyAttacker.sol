// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title ReentrancyAttacker
/// @notice Mock contract that attempts reentrancy on the PrivacyVault during token transfers.
/// @dev Used in reentrancy tests. When `attack` is true, the fallback/receive re-enters the vault.
contract ReentrancyAttacker {
    address public target;
    bytes public attackPayload;
    bool public attack;
    uint256 public reentrancyCount;

    function setTarget(address _target) external {
        target = _target;
    }

    function setAttack(bool _attack) external {
        attack = _attack;
    }

    function setAttackPayload(bytes calldata _payload) external {
        attackPayload = _payload;
    }

    /// @notice Called when this contract receives ETH or is called with unknown selector.
    fallback() external payable {
        if (attack && reentrancyCount == 0) {
            reentrancyCount++;
            (bool success,) = target.call(attackPayload);
            // Swallow revert — we want to observe the reentrancy guard revert
            success;
        }
    }

    receive() external payable {
        if (attack && reentrancyCount == 0) {
            reentrancyCount++;
            (bool success,) = target.call(attackPayload);
            success;
        }
    }
}

/// @title MaliciousERC20
/// @notice ERC20 token that re-enters the vault during transferFrom.
contract MaliciousERC20 {
    string public name = "Malicious Token";
    string public symbol = "MAL";
    uint8 public decimals = 18;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    address public attackTarget;
    bytes public attackPayload;
    bool public attackOnTransferFrom;
    uint256 public reentrancyCount;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function setAttack(address _target, bytes calldata _payload) external {
        attackTarget = _target;
        attackPayload = _payload;
        attackOnTransferFrom = true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (allowance[from][msg.sender] != type(uint256).max) {
            allowance[from][msg.sender] -= amount;
        }
        balanceOf[from] -= amount;
        balanceOf[to] += amount;

        // Re-enter the vault during transferFrom
        if (attackOnTransferFrom && reentrancyCount == 0) {
            reentrancyCount++;
            (bool success,) = attackTarget.call(attackPayload);
            success;
        }

        return true;
    }
}
