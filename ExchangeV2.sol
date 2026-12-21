// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
// One fixed, non-rebasing, exact-transfer pair. Fees accrue to LPs.
contract ExchangeV2 is ERC20, ReentrancyGuard {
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
    struct Day {uint256 volume; uint256 trades; uint256 makerFees; uint256 rebates;}
    mapping(uint256=>Day) public daysUTC;
    mapping(address=>uint256) public credits;
    uint256 public outstanding;
    event Rebate(address indexed buyer,uint256 amount);
    function preview(bool sell,uint112 n) public view returns(uint256 out,uint256 fee,uint256 rebate){
        (uint256 x,uint256 y)=sell?(a,b):(b,a);
        require(x>0 && n>0,"empty");
        if(sell)fee=uint256(n)/2000;
        uint256 paid=(uint256(n)-fee)*997;
        out=paid*y/(1000*x+paid);
        if(!sell){fee=out/2000;out-=fee;}
        rebate=fee/5;
    }
    function quote(bool sell,uint112 n) external view returns(uint256){
        (uint256 out,,)=preview(sell,n);return out;
    }
    function execute(address trader,bool sell,uint112 n,uint256 minimum) private {
        (uint256 out,uint256 fee,uint256 rebate)=preview(sell,n);
        require(out>=minimum && out>0,"minimum");
        if(sell)update(uint256(a)+n-rebate,b-out);
        else update(a-out-rebate,uint256(b)+n);
        Day storage d=daysUTC[block.timestamp/1 days];
        d.trades++;d.volume+=sell?out:n;d.makerFees+=fee-rebate;d.rebates+=rebate;
        credits[trader]+=rebate;outstanding+=rebate;
        (sell?usd:ant).safeTransfer(trader,out);
        emit Trade(trader,sell,n,out);
    }
    function swap(bool sell,uint112 n,uint256 minimum,uint256 end) external nonReentrant {
        require(block.timestamp<=end,"expired");
        receiveExact(sell?ant:usd,n);
        execute(msg.sender,sell,n,minimum);
    }
    function claim() external nonReentrant {
        uint256 n=credits[msg.sender];require(n>0,"nothing earned");
        credits[msg.sender]=0;outstanding-=n;
        ant.safeTransfer(msg.sender,n);emit Rebate(msg.sender,n);
    }

    // Each order escrows input outside reserves. Anyone can trigger full execution.
    struct Order {address trader; bool sell; uint112 amount; uint256 minimum; uint256 expiry;}
    mapping(uint256=>Order) public orders;
    uint256 public orderCount;
    event Placed(uint256 indexed id,address indexed trader);
    event Closed(uint256 indexed id,bool filled);
    function place(bool sell,uint112 n,uint256 minimum,uint256 expiry) external nonReentrant {
        require(n>0 && minimum>0 && expiry>block.timestamp,"invalid");
        receiveExact(sell?ant:usd,n);
        orders[++orderCount]=Order(msg.sender,sell,n,minimum,expiry);
        emit Placed(orderCount,msg.sender);
    }
    function cancel(uint256 id) external nonReentrant {
        Order memory o=orders[id];require(msg.sender==o.trader,"owner");
        delete orders[id];
        (o.sell?ant:usd).safeTransfer(o.trader,o.amount);
        emit Closed(id,false);
    }
    function fill(uint256 id) external nonReentrant {
        Order memory o=orders[id];require(block.timestamp<=o.expiry,"expired");
        delete orders[id];
        execute(o.trader,o.sell,o.amount,o.minimum);
        emit Closed(id,true);
    }
}

// Two independent fixed-duration streams. Idle allocations return to the sponsor on settlement.
// No external administrator can withdraw deposited LP tokens or nested editions.
contract Rewards is ReentrancyGuard {
    using SafeERC20 for IERC20;
    ExchangeV2 public immutable lp;
    IERC20 public immutable reward;
    IERC721 public immutable editions;
    uint256 public finish;
    struct Stream {uint256 total;uint256 index;uint256 last;uint256 rate;}
    struct Position {uint256 units;uint256 index;uint256 accrued;}
    mapping(bool=>Stream) public streams;
    mapping(bool=>mapping(address=>Position)) public stakes;
    mapping(uint256=>uint256) public child;
    mapping(uint256=>address) public depositor;
    mapping(address=>uint256[]) public parents;
    mapping(uint256=>uint256) private slot;
    address public sponsor;
    uint256 public idle;
    event Returned(address indexed sponsor,uint256 amount);
    uint256 constant SCALE=1e27;
    event Nested(address indexed wallet,uint256 indexed parent,uint256 childId);
    event Released(address indexed wallet,uint256 indexed parent,uint256 childId);
    event Paid(address indexed wallet,bool indexed nft,uint256 amount);
    constructor(ExchangeV2 pool,IERC721 collection,uint256 budget){
        require(address(collection).code.length>0 && budget>0 && budget<=type(uint112).max);
        lp=pool;editions=collection;
        IERC20 asset=pool.ant();reward=asset;
        streams[false].rate=budget*8/10/30 days;
        streams[true].rate=budget/5/30 days;
        require(streams[true].rate>0);
        requiredFunding=budget;
    }
    uint256 public immutable requiredFunding;
    bool public funded;
    function fund() external nonReentrant {
        require(!funded);finish=block.timestamp+30 days;
        uint256 beforeBal=reward.balanceOf(address(this));
        reward.safeTransferFrom(msg.sender,address(this),requiredFunding);
        require(reward.balanceOf(address(this))==beforeBal+requiredFunding);
        streams[false].last=block.timestamp;streams[true].last=block.timestamp;
        sponsor=msg.sender;
        idle=requiredFunding-(streams[false].rate+streams[true].rate)*30 days;
        funded=true;
    }
    function indexNow(bool nft) public view returns(uint256){
        Stream storage s=streams[nft];
        uint256 t=Math.min(block.timestamp,finish);
        if(!funded||s.total==0)return s.index;
        return s.index+(t-s.last)*s.rate*SCALE/s.total;
    }
    function pending(bool nft,address who) public view returns(uint256){
        Position storage p=stakes[nft][who];
        return p.accrued+Math.mulDiv(p.units,indexNow(nft)-p.index,SCALE);
    }
    function change(bool nft,uint256 n,bool add) private {
        Stream storage s=streams[nft];Position storage p=stakes[nft][msg.sender];
        uint256 i=indexNow(nft);
        p.accrued=pending(nft,msg.sender);p.index=i;
        uint256 t=Math.min(block.timestamp,finish);
        if(s.total==0)idle+=(t-s.last)*s.rate;
        s.index=i;s.last=t;
        if(add){require(funded && block.timestamp<finish,"inactive");s.total+=n;p.units+=n;}
        else {s.total-=n;p.units-=n;}
    }
    function stake(uint256 n) external nonReentrant {
        require(n>0);change(false,n,true);IERC20(address(lp)).safeTransferFrom(msg.sender,address(this),n);
    }
    function withdraw(uint256 n) external nonReentrant {
        require(n>0);change(false,n,false);IERC20(address(lp)).safeTransfer(msg.sender,n);
    }
    function nest(uint256 parent,uint256 kid) external nonReentrant {
        require(parent!=kid && parent>0 && kid>0,"distinct editions");
        change(true,1,true);
        editions.transferFrom(msg.sender,address(this),parent);
        editions.transferFrom(msg.sender,address(this),kid);
        slot[parent]=parents[msg.sender].length;
        parents[msg.sender].push(parent);
        depositor[parent]=msg.sender;child[parent]=kid;
        emit Nested(msg.sender,parent,kid);
    }
    function unnest(uint256 parent) external nonReentrant {
        require(depositor[parent]==msg.sender,"owner");
        uint256 kid=child[parent];
        uint256[] storage ids=parents[msg.sender];
        uint256 last=ids[ids.length-1];
        ids[slot[parent]]=last;slot[last]=slot[parent];ids.pop();delete slot[parent];
        delete depositor[parent];delete child[parent];change(true,1,false);
        editions.transferFrom(address(this),msg.sender,parent);
        editions.transferFrom(address(this),msg.sender,kid);
        emit Released(msg.sender,parent,kid);
    }
    function settle() external nonReentrant {
        require(funded && block.timestamp>=finish,"running");
        change(false,0,false);change(true,0,false);
        uint256 n=idle;require(n>0,"settled");
        idle=0;reward.safeTransfer(sponsor,n);emit Returned(sponsor,n);
    }
    function harvest(bool nft) external nonReentrant {
        change(nft,0,false);
        Position storage p=stakes[nft][msg.sender];
        uint256 n=p.accrued;require(n>0,"nothing earned");p.accrued=0;
        reward.safeTransfer(msg.sender,n);
        emit Paid(msg.sender,nft,n);
    }
}
