// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";

contract Studio is ERC721URIStorage, ReentrancyGuard {
    uint256 public count;
    mapping(uint256=>address) public creator;
    constructor() ERC721("ANTVERSE Studio","BMNFT") {}
    function create(string calldata uri) external nonReentrant returns(uint256 id){
        require(bytes(uri).length>0 && bytes(uri).length<=4096,"metadata length");
        id=++count;
        creator[id]=msg.sender;
        _safeMint(msg.sender,id);
        _setTokenURI(id,uri);
    }
}

// One fixed, non-rebasing, exact-transfer pair. Fees accrue to LPs.
contract Pool is ERC20, ReentrancyGuard {
    using SafeERC20 for IERC20;
    IERC20 public immutable ant;
    IERC20 public immutable usd;
    uint112 public a;
    uint112 public b;
    event Trade(address indexed trader,bool sell,uint256 input,uint256 output);
    constructor(IERC20 x,IERC20 y) ERC20("ANTVERSE LP","ANT-LP"){
        require(x!=y && address(x).code.length>0 && address(y).code.length>0);
        ant=x; usd=y;
    }
    function receiveExact(IERC20 t,uint256 n) private {
        uint256 beforeBal=t.balanceOf(address(this));
        t.safeTransferFrom(msg.sender,address(this),n);
        require(t.balanceOf(address(this))==beforeBal+n,"transfer tax");
    }
    function update(uint256 x,uint256 y) private {
        require(x<=type(uint112).max && y<=type(uint112).max,"reserve cap");
        a=uint112(x); b=uint112(y);
    }
    function add(uint112 x,uint112 y,uint256 minShares,uint256 end) external nonReentrant {
        require(block.timestamp<=end && x>0 && y>0);
        uint256 s=totalSupply();
        uint256 m;
        if(s==0){
            m=Math.sqrt(uint256(x)*y)-1000;
            _mint(address(1),1000);
        } else {
            m=Math.min(uint256(x)*s/a,uint256(y)*s/b);
            x=uint112(Math.ceilDiv(m*a,s)); y=uint112(Math.ceilDiv(m*b,s));
        }
        require(m>=minShares && m>0,"shares");
        receiveExact(ant,x); receiveExact(usd,y);
        update(uint256(a)+x,uint256(b)+y);
        _mint(msg.sender,m);
    }
    function remove(uint256 m,uint256 minA,uint256 minB,uint256 end) external nonReentrant {
        require(block.timestamp<=end && m<=balanceOf(msg.sender));
        uint256 x=m*a/totalSupply(); uint256 y=m*b/totalSupply();
        require(x>=minA && y>=minB && x>0 && y>0,"minimum");
        _burn(msg.sender,m); update(a-x,b-y);
        ant.safeTransfer(msg.sender,x); usd.safeTransfer(msg.sender,y);
    }
    function quote(bool sell,uint112 n) public view returns(uint256){
        (uint256 x,uint256 y)=sell?(a,b):(b,a);
        require(x>0 && n>0,"empty");
        uint256 paid=uint256(n)*997;
        return paid*y/(1000*x+paid);
    }
    function swap(bool sell,uint112 n,uint256 minimum,uint256 end) external nonReentrant {
        require(block.timestamp<=end,"expired");
        uint256 out=quote(sell,n);
        require(out>=minimum && out>0,"minimum");
        receiveExact(sell?ant:usd,n);
        if(sell) update(uint256(a)+n,b-out);
        else update(a-out,uint256(b)+n);
        (sell?usd:ant).safeTransfer(msg.sender,out);
        emit Trade(msg.sender,sell,n,out);
    }
}

contract DemoToken is ERC20 {
    uint8 immutable precision;
    constructor(string memory t,uint8 d) ERC20(t,t){
        require(block.chainid==31337);
        precision=d; _mint(msg.sender,1_000_000_000*10**uint256(d));
    }
    function decimals() public view override returns(uint8){return precision;}
}

// Manually attested bridge. The operator must verify finality and event fields.
// Event IDs use source tx hash and log index. One canonical vault per deployment.
contract Vault is ReentrancyGuard {
    using SafeERC20 for IERC20;
    IERC20 public immutable token;
    address public immutable operator;
    mapping(uint256=>uint256) public locked;
    mapping(bytes32=>bool) public released;
    event Locked(uint256 indexed destination,address indexed recipient,uint256 amount);
    event Released(bytes32 indexed id,address indexed recipient,uint256 amount);
    constructor(IERC20 t,address op){
        require((block.chainid==56 || block.chainid==31337) && address(t).code.length>0 && op!=address(0));
        token=t; operator=op;
    }
    function lock(uint256 dest,address recipient,uint256 n) external nonReentrant {
        require(dest==1||dest==5042||dest==137||dest==42161||dest==43114||dest==8453||dest==10);
        require(recipient!=address(0)&&n>0);
        uint256 b=token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender,address(this),n);
        require(token.balanceOf(address(this))==b+n);
        locked[dest]+=n;
        emit Locked(dest,recipient,n);
    }
    function release(uint256 source,bytes32 txHash,uint256 logIndex,address recipient,uint256 n) external nonReentrant {
        bytes32 id=keccak256(abi.encode(source,txHash,logIndex));
        require(msg.sender==operator && !released[id] && recipient!=address(0) && n>0 && txHash!=0);
        released[id]=true;
        locked[source]-=n;
        token.safeTransfer(recipient,n);
        emit Released(id,recipient,n);
    }
}
contract WrappedANTVERSE is ERC20 {
    uint8 immutable precision;
    address public immutable operator;
    address public immutable vault;
    uint256 public immutable cap;
    mapping(bytes32=>bool) public minted;
    event Redeem(address indexed recipient,uint256 amount);
    event Issued(bytes32 indexed id,address indexed recipient,uint256 amount);
    constructor(address op,address v,uint8 d,uint256 limit) ERC20("ANTVERSE","ANTVERSE"){
        uint256 c=block.chainid;
        require(c==1||c==5042||c==137||c==42161||c==43114||c==8453||c==10||c==31337);
        require(op!=address(0)&&v!=address(0)&&limit>0);
        operator=op;vault=v;precision=d;cap=limit;
    }
    function decimals() public view override returns(uint8){return precision;}
    function issue(bytes32 txHash,uint256 logIndex,address recipient,uint256 n) external {
        bytes32 id=keccak256(abi.encode(vault,txHash,logIndex));
        require(msg.sender==operator && !minted[id] && n>0 && txHash!=0 && totalSupply()+n<=cap);
        minted[id]=true;
        _mint(recipient,n);
        emit Issued(id,recipient,n);
    }
    function redeem(address bscRecipient,uint256 n) external {
        require(bscRecipient!=address(0)&&n>0);
        _burn(msg.sender,n);
        emit Redeem(bscRecipient,n);
    }
}
