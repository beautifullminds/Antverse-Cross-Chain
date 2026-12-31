// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IPancakePositions is IERC721 {
    // A static tuple has the same ABI encoding as the manager's 12 return values.
    struct Position {
        uint96 nonce;
        address operator;
        address token0;
        address token1;
        uint24 fee;
        int24 tickLower;
        int24 tickUpper;
        uint128 liquidity;
        uint256 feeGrowthInside0LastX128;
        uint256 feeGrowthInside1LastX128;
        uint128 tokensOwed0;
        uint128 tokensOwed1;
    }
    struct CollectParams {
        uint256 tokenId;
        address recipient;
        uint128 amount0Max;
        uint128 amount1Max;
    }
    function factory() external view returns (address);
    function deployer() external view returns (address);
    function positions(uint256 tokenId) external view returns (Position memory);
    function collect(CollectParams calldata params) external payable returns (uint256, uint256);
}

interface IPancakeFactory {
    function getPool(address token0, address token1, uint24 fee) external view returns (address);
}

/// @notice Opt-in custody for individual BNB Chain ANTv/USDT positions. No shares or strategy.
/// @dev Approve one ID and call deposit. Raw transfers and direct mints may be permanently lost.
contract V3PositionVault is IERC721Receiver, ReentrancyGuard {
    IPancakePositions public constant MANAGER = IPancakePositions(0x46A15B0b27311cedF172AB29E4f4766fbE7F4364);
    address public constant FACTORY = 0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865;
    address public constant DEPLOYER = 0x41ff9AA7e16B8B1a8a8dc4f0eFacd93D02d071c9;
    address public constant POOL = 0x747b21A218382Eae91d7479e51093a5a49ccC3Dd;
    address public constant TOKEN0 = 0x55d398326f99059fF775485246999027B3197955; // USDT
    address public constant TOKEN1 = 0xf9FA938a18D73246298ef99C7d6D75DCA7Eb2A48; // ANTv
    uint24 public constant FEE = 100;

    mapping(uint256 tokenId => address) public depositorOf;
    address private pendingFrom;
    uint256 private pendingId;

    error WrongNetworkOrPool();
    error NotOwner();
    error IneligiblePosition();
    error UnexpectedTransfer();
    error NotDepositor();
    error InvalidRecipient();

    event Deposited(uint256 indexed tokenId, address indexed depositor, uint128 liquidity);
    event Collected(uint256 indexed tokenId, address indexed depositor, uint256 amount0, uint256 amount1);
    event Withdrawn(uint256 indexed tokenId, address indexed depositor, address indexed recipient);

    constructor() {
        if (block.chainid != 56 || address(MANAGER).code.length == 0 || FACTORY.code.length == 0 ||
            POOL.code.length == 0 || TOKEN0.code.length == 0 || TOKEN1.code.length == 0 ||
            MANAGER.factory() != FACTORY || MANAGER.deployer() != DEPLOYER ||
            IPancakeFactory(FACTORY).getPool(TOKEN0, TOKEN1, FEE) != POOL) revert WrongNetworkOrPool();
    }

    function deposit(uint256 tokenId) external nonReentrant {
        if (depositorOf[tokenId] != address(0) || MANAGER.ownerOf(tokenId) != msg.sender) revert NotOwner();
        IPancakePositions.Position memory p = MANAGER.positions(tokenId);
        if (p.token0 != TOKEN0 || p.token1 != TOKEN1 || p.fee != FEE || p.liquidity == 0)
            revert IneligiblePosition();

        pendingFrom = msg.sender;
        pendingId = tokenId;
        MANAGER.safeTransferFrom(msg.sender, address(this), tokenId);
        if (pendingFrom != address(0) || MANAGER.ownerOf(tokenId) != address(this)) revert UnexpectedTransfer();
        depositorOf[tokenId] = msg.sender;
        emit Deposited(tokenId, msg.sender, p.liquidity);
    }

    // This callback runs inside deposit's guard. Consume the pending transfer exactly once.
    function onERC721Received(address operator, address from, uint256 tokenId, bytes calldata data)
        external override returns (bytes4)
    {
        if (msg.sender != address(MANAGER) || operator != address(this) || from == address(0) ||
            from != pendingFrom || tokenId != pendingId || data.length != 0) revert UnexpectedTransfer();
        delete pendingFrom;
        delete pendingId;
        return IERC721Receiver.onERC721Received.selector;
    }

    /// @notice Includes unclaimed principal from any liquidity reduction before deposit.
    function collect(uint256 tokenId) external nonReentrant returns (uint256 amount0, uint256 amount1) {
        if (depositorOf[tokenId] != msg.sender) revert NotDepositor();
        (amount0, amount1) = MANAGER.collect(IPancakePositions.CollectParams(
            tokenId, msg.sender, type(uint128).max, type(uint128).max
        ));
        emit Collected(tokenId, msg.sender, amount0, amount1);
    }

    /// @notice Return the intact NFT. Any uncollected amounts travel with it.
    /// @dev A smart wallet can specify a compatible recipient if it cannot receive ERC-721s.
    function withdraw(uint256 tokenId, address recipient) external nonReentrant {
        if (depositorOf[tokenId] != msg.sender) revert NotDepositor();
        if (recipient == address(0) || recipient == address(this) || recipient == address(MANAGER))
            revert InvalidRecipient();
        delete depositorOf[tokenId];
        MANAGER.safeTransferFrom(address(this), recipient, tokenId);
        if (MANAGER.ownerOf(tokenId) != recipient) revert UnexpectedTransfer();
        emit Withdrawn(tokenId, msg.sender, recipient);
    }
}
