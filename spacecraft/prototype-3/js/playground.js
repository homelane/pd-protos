/* ===================== SpaceCraft Canvas: the module playground's old address =====================
   editor.html?playground opened one V3 unit on the canvas with its card (PD, 12 Dec 2026). On 13 Dec 2026 PD gave the
   playground its own layout: "we can use the left-side panel very well to bring a unit forward into the canvas ... front
   view, top view ... a 3-4 view. On the right-hand side ... all the controls in the order in which things get decided ...
   One side of the canvas should just show the drill patterns." That is playground.html (js/playground_app.js), on
   SpaceCraft's layer engine. This only forwards the old address there, before the canvas starts a home.
   Not in the headless engine or the deployed build. */
(function(){
  if(window.SC_HEADLESS || window.SC_DEPLOY) return;
  const params=new URLSearchParams(location.search);
  if(!params.has('playground')) return;
  window.SC_PLAYGROUND=true;
  location.replace('playground.html');
})();
