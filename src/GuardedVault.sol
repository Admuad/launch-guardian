// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title GuardedVault
/// @notice Demo vault for Launch Guardian. The owner holds full control.
///         The agent address may call pause() and nothing else that moves
///         funds or changes state. `legacyWithdraw` is an intentionally
///         vulnerable demo path so the agent has a real drain to stop;
///         it is not a pattern for production contracts.
contract GuardedVault {
    address public owner;
    address public agent;
    bool public paused;

    mapping(address => uint256) public balances;

    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event Drained(address indexed caller, uint256 amount);
    event Paused(address indexed caller);
    event Unpaused(address indexed caller);
    event AgentSet(address indexed agent);
    event AgentRevoked(address indexed agent);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error NotOwner();
    error NotOwnerOrAgent();
    error VaultPaused();
    error InsufficientBalance();
    error InsufficientVaultFunds();
    error AgentCannotWithdraw();
    error ZeroAddress();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert VaultPaused();
        _;
    }

    constructor(address agent_) {
        owner = msg.sender;
        if (agent_ != address(0)) {
            agent = agent_;
            emit AgentSet(agent_);
        }
    }

    receive() external payable {
        balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function deposit() external payable {
        balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    /// @notice Normal user withdrawal of the caller's own balance.
    function withdraw(uint256 amount) external whenNotPaused {
        if (msg.sender == agent) revert AgentCannotWithdraw();
        if (balances[msg.sender] < amount) revert InsufficientBalance();
        balances[msg.sender] -= amount;
        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    /// @notice Intentionally vulnerable demo drain path. Anyone except the
    ///         agent can pull funds without a balance check while unpaused.
    ///         Exists only so the guardian agent can be shown stopping a
    ///         real drain. Blocked while paused.
    function legacyWithdraw(uint256 amount) external whenNotPaused {
        if (msg.sender == agent) revert AgentCannotWithdraw();
        if (address(this).balance < amount) revert InsufficientVaultFunds();
        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Drained(msg.sender, amount);
    }

    /// @notice Pause the vault. Owner or agent may pause.
    function pause() external {
        if (msg.sender != owner && msg.sender != agent) revert NotOwnerOrAgent();
        paused = true;
        emit Paused(msg.sender);
    }

    /// @notice Unpause the vault. Owner only. The agent can never unpause.
    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    function setAgent(address agent_) external onlyOwner {
        if (agent_ == address(0)) revert ZeroAddress();
        agent = agent_;
        emit AgentSet(agent_);
    }

    function revokeAgent() external onlyOwner {
        address previous = agent;
        agent = address(0);
        emit AgentRevoked(previous);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        address previous = owner;
        owner = newOwner;
        emit OwnershipTransferred(previous, newOwner);
    }
}
