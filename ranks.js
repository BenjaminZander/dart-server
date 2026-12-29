(function(g){const T=[["Bronze",0,"#cd7f45"],["Silver",900,"#c9d3de"],["Gold",1100,"#f4c542"],["Platinum",1300,"#5fe0d0"],["Diamond",1500,"#6ab6ff"],["Elite",1800,"#c77dff"]];
const index=r=>T.reduce((k,t,i)=>r>=t[1]?i:k,0);
function elo(w,l){const d=Math.round(32*(1-1/(1+10**((l-w)/400))));return[w+d,Math.max(0,l-d)]}
const R={T,index,elo};if(typeof module!=="undefined")module.exports=R;else g.Ranks=R})(this);
