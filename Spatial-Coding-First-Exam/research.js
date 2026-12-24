(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const set = (id,value) => { el(id).textContent = value; };
  const signed = value => (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value).toFixed(1);
  const scope = el('ablation-scope');
  for (const [key,name] of Object.entries({all:'All six datasets',...benchmark.datasets})) scope.add(new Option(name,key));
  function ablation() {
    const inputs = {single_rgb:'Single view · uncalibrated',single_calibrated:'Single view · calibrated',mv3_narrow:'Three views · narrow',mv3_wide:'Three views · wide'};
    const rows = Object.keys(inputs).map(key => inputResults.find(d => d.scope===scope.value && d.model===key));
    const metrics = ['delta1','abs_rel','rmse_m','miou','lpips'];
    const data = rows.map(r => [100*r.delta1,r.abs_rel,r.rmse_m,100*r.miou,r.lpips]);
    const best = metrics.map((_,i) => (i===0 || i===3 ? Math.max : Math.min)(...data.slice(1).map(v=>v[i])));
    el('ablation').tBodies[0].innerHTML = data.map((v,i) =>
      '<tr><td>'+inputs[rows[i].model]+'</td>'+v.map((n,j) => {
        const val=n.toFixed([1,3,2,1,3][j]);
        const result=i>0 && n===best[j] ? '<strong>'+val+'</strong>' : val;
        return j===0 ? '<td><div class="delta-meter"><i style="width:'+n+'%"></i><span>'+result+'</span></div></td>' : '<td>'+result+'</td>';
      }).join('')+'</tr>').join('');
    const label=scope.value==='all' ? 'Across six datasets' : 'On '+scope.selectedOptions[0].text;
    set('ablation-delta',label+', the change in δ₁ relative to one calibrated view is '+signed(data[2][0]-data[1][0])+' percentage points with a narrow baseline and '+signed(data[3][0]-data[1][0])+' with a wide baseline.');
  }
  scope.onchange=ablation;
  ablation();

  function picker(id,select,initial=0) {
    const buttons=[...el(id).querySelectorAll('button')];
    const show=i=>{
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
      select(i);
    };
    buttons.forEach((b,i)=>b.onclick=()=>show(i));
    show(initial);
  }
  const studies=[
    {file:'KITTI',source:'KITTI 2015 · 000003',title:'Camera height',label:'Height above the road',output:'Distance to a road point',base:1.65,lo:1.35,hi:1.95,step:.01,digits:2,unit:'m',
      context:'The program projects a pixel onto the road. With a fixed viewing angle, raising the camera increases the inferred distance to the same road point in direct proportion.'},
    {file:'ScanNetpp',source:'ScanNet++ · 027cd6ea0f',title:'Worktop height',label:'Height above the floor',output:'Depth of the cup base',base:.905,lo:.805,hi:1.005,step:.005,digits:3,unit:'m',
      context:'The cup rests on a worktop 0.480 m below the camera. Raise the worktop by 5 cm while keeping the contact pixel fixed. The inferred cup depth falls by 10.4%.'},
    {file:'YCB_shared48',source:'YCB-Video · ycb_0000',title:'Carton width',label:'Assumed width',output:'Distance between corners',base:8.4,lo:6.4,hi:10.4,step:.1,digits:1,unit:'cm',
      context:'The program starts at one visible corner of a carton. Its assumed width sets the distance to the next corner along that edge.'}
  ];
  const slider=el('scale-assumption');
  picker('scale-picker',i=>{
    const x=studies[i];
    el('scale-image').src='assets/scale/'+x.file+'.png';
    el('scale-image').alt=x.source+' reconstructed by GPT-6.3 Astra Max';
    set('scale-source',x.source+' · GPT-6.3 Astra [Max]');
    set('scale-title',x.title);set('scale-context',x.context);
    set('scale-input-label',x.label);set('scale-output-label','Change in '+x.output.toLowerCase());
    const format=n=>n.toFixed(x.digits)+' '+x.unit;
    set('scale-base','Original assumption · '+format(x.base));
    set('scale-min',format(x.lo));set('scale-max',format(x.hi));
    slider.min=x.lo;slider.max=x.hi;slider.step=x.step;
    slider.oninput=()=>{
      const n=slider.valueAsNumber;
      const ratio=i===1 ? 1-(n-x.base)/.480 : n/x.base;
      set('scale-reading',format(n));
      slider.setAttribute('aria-valuetext',format(n));
      set('scale-change',signed((ratio-1)*100)+'%');
      document.querySelector('.scale-bars i').style.width=ratio*75+'%';
    };
    el('scale-reset').onclick=()=>{slider.value=x.base;slider.oninput();};
    el('scale-reset').onclick();
  },1);

  const examples=[
    ['KITTI 2015','000150','0.387','0.243','0.567'],
    ['ScanNet++','523657b4d0','0.436','0.284','0.627'],
    ['YCB-Video','ycb_0013','0.371','0.195','0.649']
  ];
  picker('featured-picker',i=>{
    const [domain,id,...scores]=examples[i];
    set('featured-scene',domain+' · '+id);
    const items=['Input RGB','Kimi K3.1 Pro','GPT-6.3 Astra [Max]','Claude Opus 5.5'].map((label,j)=>{
      const n=i*4+j+1;
      const path='assets/featured/image'+(n===1?'':n)+(j===2?'.png':'.jpeg');
      const figure=document.createElement('figure');
      figure.innerHTML='<figcaption>'+label+'</figcaption><a href="'+path+'"><img loading="lazy" alt="'+domain+' '+id+' · '+label+'" src="'+path+'"></a><p>'+(j?'LPIPS ↓ &nbsp;<b>'+scores[j-1]+'</b>':'Reference')+'</p>';
      return figure;
    });
    el('featured-grid').replaceChildren(...items);
  },1);
  el('cite-copy').onclick=async()=>{
    const code=el('bibtex');
    try{
      await navigator.clipboard.writeText(code.textContent);
      set('copy-feedback','BibTeX copied.');
    } catch {
      const r=document.createRange();r.selectNodeContents(code);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(r);
      set('copy-feedback',document.execCommand('copy')?'BibTeX copied.':'Citation selected. Use the copy command in your browser.');
    }
  };
})();
