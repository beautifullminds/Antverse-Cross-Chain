// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";

contract Marketplace is ERC721URIStorage, ReentrancyGuard, Ownable2Step {
    using SafeERC20 for IERC20;
    struct Listing {
        address asset;
        address treasury;
        uint256 price;
        uint256 remaining;
        string uri;
    }
    mapping(uint256=>Listing) public listings;
    mapping(uint256=>uint256) public itemOf;
    uint256 public items;
    uint256 public count;
    event Listed(uint256 indexed item);
    event Closed(uint256 indexed item);
    event Purchased(uint256 indexed item,uint256 indexed tokenId,address indexed buyer,address asset,uint256 paid);

    constructor(address admin) ERC721("ANTVERSE Editions","ANTNFT") Ownable(admin) {}

    function list(address asset,address treasury,uint256 price,uint256 units,string calldata uri)
        external onlyOwner returns(uint256 item){
        require(asset.code.length!=0 && treasury!=address(0) && treasury!=address(this),"configuration");
        require(price>0 && units>0 && bytes(uri).length>0 && bytes(uri).length<=4096,"terms");
        item=++items;
        listings[item]=Listing(asset,treasury,price,units,uri);
        emit Listed(item);
    }
    function close(uint256 item) external onlyOwner {
        listings[item].remaining=0;
        emit Closed(item);
    }
    function buy(uint256 item,address asset,uint256 price,uint256 deadline) external nonReentrant returns(uint256 id){
        Listing storage sale=listings[item];
        require(block.timestamp<=deadline && sale.remaining>0,"expired or unavailable");
        require(asset==sale.asset && price==sale.price && msg.sender!=sale.treasury,"terms");
        sale.remaining--;
        IERC20 payment=IERC20(asset);
        uint256 beforeBalance=payment.balanceOf(sale.treasury);
        payment.safeTransferFrom(msg.sender,sale.treasury,price);
        require(payment.balanceOf(sale.treasury)==beforeBalance+price,"short payment");
        id=++count;
        itemOf[id]=item;
        _safeMint(msg.sender,id);
        _setTokenURI(id,sale.uri);
        emit Purchased(item,id,msg.sender,asset,price);
    }
}
