/* Startseite: zeichnet die Konstruktionen im Hero nacheinander.
   Jede Szene (<g class="hp-scene" data-dauer="…">) zeichnet sich, bleibt stehen und blendet in die nächste über.
   Bei „Bewegung reduzieren“ bleibt die erste Szene fertig gezeichnet stehen. */
(function(){
  var svg=document.querySelector('.hero-plan'); if(!svg) return;
  var sc=[].slice.call(svg.querySelectorAll('.hp-scene')); if(sc.length<2) return;
  if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var HALTEN=4500, BLENDE=1800, i=0, timer=null, sichtbar=true, wartet=false;

  function plane(){
    clearTimeout(timer);
    timer=setTimeout(weiter,(parseFloat(sc[i].dataset.dauer)||10)*1000+HALTEN);
  }
  function weiter(){
    if(document.hidden||!sichtbar){wartet=true;return;}
    var alt=sc[i]; i=(i+1)%sc.length; var neu=sc[i];
    alt.classList.add('out');
    setTimeout(function(){alt.classList.remove('on','out');},BLENDE);
    setTimeout(function(){neu.classList.remove('out');void neu.getBBox();neu.classList.add('on');plane();},BLENDE*.6);
  }
  function fortsetzen(){if(wartet&&!document.hidden&&sichtbar){wartet=false;weiter();}}
  document.addEventListener('visibilitychange',fortsetzen);
  if('IntersectionObserver' in window){
    new IntersectionObserver(function(e){sichtbar=e[0].isIntersecting;fortsetzen();}).observe(svg);
  }
  plane();
})();
