const socket = io();
const $ = id => document.getElementById(id);
const screens = ["lobby","waiting","game","result"];
let side = 0, room = null, latest = null, names = ["Player 1","Player 2"];
let input = {left:false,right:false,jump:false,hit:false,smash:false};
let toastTimer;
function screen(name){screens.forEach(s=>$(s).classList.toggle("hidden",s!==name))}
function showToast(msg){$("toast").textContent=msg;$("toast").classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.add("hidden"),1150)}
function playerName(){return $("playerName").value.trim().slice(0,18)||"Player"}
function enterRoom(data){side=data.side;room=data.code;$("shownCode").textContent=room;$("youName").textContent=playerName();screen("waiting")}
$("createBtn").onclick=()=>{ $("lobbyError").textContent="";socket.emit("room:create",{name:playerName()},r=>{if(r.ok)enterRoom(r);else $("lobbyError").textContent=r.error})};
$("joinBtn").onclick=()=>{ $("lobbyError").textContent="";socket.emit("room:join",{code:$("roomCode").value,name:playerName()},r=>{if(r.ok){enterRoom(r)}else $("lobbyError").textContent=r.error})};
$("copyBtn").onclick=async()=>{try{await navigator.clipboard.writeText(room);$("copyBtn").textContent="COPIED!"}catch{$("copyBtn").textContent=room}};
$("backBtn").onclick=()=>{socket.disconnect();socket.connect();screen("lobby")};
$("quitBtn").onclick=()=>{socket.disconnect();socket.connect();room=null;screen("lobby")};
$("resultLobbyBtn").onclick=()=>{socket.disconnect();socket.connect();room=null;screen("lobby")};
socket.on("room:update",r=>{if(r.code!==room)return;const opponent=r.players[1-side];$("opponentName").textContent=opponent?opponent.name:"Waiting for player";$("opponentStatus").textContent=opponent?"CONNECTED":"AWAITING CHALLENGER";});
socket.on("match:start",({game})=>{latest=game;names=[ $("youName").textContent, $("opponentName").textContent ];$("p0label").textContent=side===0?names[0]:names[1];$("p1label").textContent=side===0?names[1]:names[0];$("controlsCopy").textContent=side===0?"A / D MOVE · W JUMP · SPACE HIT · SHIFT SMASH":"← / → MOVE · ↑ JUMP · ENTER HIT · SHIFT SMASH";screen("game");showToast("MATCH ON — GOOD LUCK!");});
socket.on("state",g=>{latest=g;$("score0").textContent=g.score[side];$("score1").textContent=g.score[1-side]});
socket.on("point",p=>{showToast((p.winner===side?"POINT FOR YOU":"POINT FOR OPPONENT")+" · "+p.reason.toUpperCase());$("score0").textContent=p.score[side];$("score1").textContent=p.score[1-side]});
socket.on("match:over",r=>{ $("winnerTitle").textContent=r.winner===side?"YOU WIN.":"MATCH LOST."; $("resultScore").textContent=r.score[side]+" — "+r.score[1-side];screen("result")});
socket.on("opponent:left",()=>{if(!["lobby"].includes(screens.find(s=>!$(s).classList.contains("hidden"))))showToast("OPPONENT DISCONNECTED")});
$("rematchBtn").onclick=()=>socket.emit("match:rematch");
function setKey(k,v){input[k]=v;socket.emit("input",input)}
const keyMap={KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right",KeyW:"jump",ArrowUp:"jump",Space:"hit",Enter:"hit",ShiftLeft:"smash",ShiftRight:"smash"};
window.addEventListener("keydown",e=>{const k=keyMap[e.code];if(k){e.preventDefault();setKey(k,true)}});
window.addEventListener("keyup",e=>{const k=keyMap[e.code];if(k){e.preventDefault();setKey(k,false)}});
window.addEventListener("blur",()=>{Object.keys(input).forEach(k=>input[k]=false);socket.emit("input",input)});
document.querySelectorAll(".mobile-controls button").forEach(btn=>{const k=btn.dataset.key;const down=e=>{e.preventDefault();setKey(k,true)},up=e=>{e.preventDefault();setKey(k,false)};btn.addEventListener("pointerdown",down);["pointerup","pointerleave","pointercancel"].forEach(ev=>btn.addEventListener(ev,up))});

// Canvas renderer: coordinates are server-authoritative; this client only draws.
const canvas=$("court"),ctx=canvas.getContext("2d");
function draw(){
 const w=1000,h=560;ctx.clearRect(0,0,w,h);
 const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,"#16443d");grad.addColorStop(1,"#0b302d");ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 // court floor and subtle texture
 for(let i=0;i<12;i++){ctx.fillStyle=i%2?"#ffffff04":"#00000005";ctx.fillRect(i*84,0,42,h)}
 ctx.strokeStyle="#d9f1d4";ctx.lineWidth=3;ctx.globalAlpha=.85;
 ctx.strokeRect(65,105,870,405);ctx.beginPath();ctx.moveTo(65,307);ctx.lineTo(935,307);ctx.moveTo(250,105);ctx.lineTo(250,510);ctx.moveTo(750,105);ctx.lineTo(750,510);ctx.moveTo(65,155);ctx.lineTo(935,155);ctx.stroke();ctx.globalAlpha=1;
 // net
 ctx.strokeStyle="#e4eee1";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(500,290);ctx.lineTo(500,510);ctx.stroke();ctx.lineWidth=1;ctx.strokeStyle="#b9d1c7";for(let y=300;y<510;y+=13){ctx.beginPath();ctx.moveTo(492,y);ctx.lineTo(508,y);ctx.stroke()}
 ctx.fillStyle="#d6ff55";ctx.fillRect(490,286,20,5);
 // stadium lights
 ctx.fillStyle="#d6ff5510";ctx.beginPath();ctx.ellipse(500,40,350,90,0,0,Math.PI*2);ctx.fill();
 if(latest){
  latest.players.forEach((p,i)=>drawPlayer(p,i));
  drawShuttle(latest.shuttle);
 }
 requestAnimationFrame(draw);
}
function drawPlayer(p,i){
 const x=p.x,y=p.y,flip=i===0?1:-1;ctx.save();ctx.translate(x,y);ctx.scale(flip,1);
 // shadow
 ctx.fillStyle="#061d1a88";ctx.beginPath();ctx.ellipse(0,0,34,8,0,0,Math.PI*2);ctx.fill();
 // legs
 ctx.strokeStyle="#f0c5a2";ctx.lineWidth=10;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-8,-29);ctx.lineTo(-13,-5);ctx.lineTo(-22,0);ctx.moveTo(9,-29);ctx.lineTo(15,-8);ctx.lineTo(24,0);ctx.stroke();
 // shoes
 ctx.strokeStyle="#e7f0df";ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(-22,0);ctx.lineTo(-10,0);ctx.moveTo(18,0);ctx.lineTo(29,0);ctx.stroke();
 // body
 ctx.fillStyle=i===0?"#d6ff55":"#ff805c";ctx.beginPath();ctx.roundRect(-17,-75,34,48,10);ctx.fill();
 // neck and head
 ctx.fillStyle="#e9b994";ctx.fillRect(-5,-83,10,12);ctx.fillStyle="#e9b994";ctx.beginPath();ctx.arc(0,-91,15,0,Math.PI*2);ctx.fill();
 ctx.fillStyle="#152d2b";ctx.beginPath();ctx.arc(0,-97,15,Math.PI,Math.PI*2);ctx.fill();
 // racket arm
 ctx.strokeStyle="#e9b994";ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(10,-67);ctx.lineTo(28,-54);ctx.stroke();
 const swing=p.swing>0?-.8:0;ctx.save();ctx.translate(28,-54);ctx.rotate(swing);ctx.strokeStyle="#e9eee0";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(24,-24);ctx.stroke();ctx.strokeStyle="#d6ff55";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(32,-32,8,16,-.7,0,Math.PI*2);ctx.stroke();ctx.restore();
 ctx.restore();
}
function drawShuttle(s){
 ctx.save();ctx.translate(s.x,s.y);ctx.rotate(Math.atan2(s.vy,s.vx)+Math.PI/2);
 ctx.fillStyle="#fff8dc";ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(-11,-12);ctx.lineTo(11,-12);ctx.closePath();ctx.fill();
 ctx.strokeStyle="#d6ff55";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-10,-10);ctx.lineTo(0,12);ctx.lineTo(10,-10);ctx.stroke();
 ctx.fillStyle="#ff805c";ctx.beginPath();ctx.arc(0,12,4,0,Math.PI*2);ctx.fill();ctx.restore();
}
draw();
