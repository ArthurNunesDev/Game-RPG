import{n as e,t}from"./ContactShadows-rzaI73VJ.js";import{n,t as r}from"./react-three-fiber.esm-DTF0so40.js";import{G as i,H as a,J as o,T as s}from"./index-BUy1yQvs.js";import{Dr as c,O as l,Qn as u,U as d,Z as f,ar as p,ct as m,kr as h,ma as g,no as _,qa as v,ro as y,ta as b,tr as x,wr as S}from"./three.core-DYovrwfO.js";import{f as C,g as w,i as T,n as E}from"./ModularCharacter-D5OTAPuB.js";import{a as D,i as O,o as k,r as A}from"./ArenaPage-BJsMZdW3.js";import{M as j}from"./sheet-DSNke43I.js";var M=o(i()),ee=o(a()),N=new y,P=new y,te=new y,F=new _;function ne(e,t,n){let r=N.setFromMatrixPosition(e.matrixWorld);r.project(t);let i=n.width/2,a=n.height/2;return[r.x*i+i,-(r.y*a)+a]}function re(e,t){let n=N.setFromMatrixPosition(e.matrixWorld),r=P.setFromMatrixPosition(t.matrixWorld),i=n.sub(r),a=t.getWorldDirection(te);return i.angleTo(a)>Math.PI/2}function ie(e,t,n,r){let i=N.setFromMatrixPosition(e.matrixWorld),a=i.clone();a.project(t),F.set(a.x,a.y),n.setFromCamera(F,t);let o=n.intersectObjects(r,!0);if(o.length){let e=o[0].distance;return i.distanceTo(n.ray.origin)<e}return!0}function ae(e,t){if(t instanceof c)return t.zoom;if(t instanceof h){let n=N.setFromMatrixPosition(e.matrixWorld),r=P.setFromMatrixPosition(t.matrixWorld),i=t.fov*Math.PI/180,a=n.distanceTo(r);return 1/(2*Math.tan(i/2)*a)}return 1}function oe(e,t,n){if(t instanceof h||t instanceof c){let r=N.setFromMatrixPosition(e.matrixWorld),i=P.setFromMatrixPosition(t.matrixWorld),a=r.distanceTo(i),o=(n[1]-n[0])/(t.far-t.near),s=n[1]-o*t.far;return Math.round(o*a+s)}}var I=e=>Math.abs(e)<1e-10?0:e;function L(e,t,n=``){let r=`matrix3d(`;for(let n=0;n!==16;n++)r+=I(t[n]*e.elements[n])+(n===15?`)`:`,`);return n+r}var se=(e=>t=>L(t,e))([1,-1,1,1,1,-1,1,1,1,-1,1,1,1,-1,1,1]),ce=(e=>(t,n)=>L(t,e(n),`translate(-50%,-50%)`))(e=>[1/e,1/e,1/e,1,-1/e,-1/e,-1/e,-1,1/e,1/e,1/e,1,1,1,1,1]);function le(e){return e&&typeof e==`object`&&`current`in e}var R=M.forwardRef(({children:e,eps:t=.001,style:r,className:i,prepend:a,center:o,fullscreen:s,portal:c,distanceFactor:l,sprite:u=!1,transform:d=!1,occlude:f,onOcclude:p,castShadow:m,receiveShadow:h,material:g,geometry:_,zIndexRange:v=[16777271,0],calculatePosition:b=ne,as:x=`div`,wrapperClass:S,pointerEvents:T=`auto`,...E},D)=>{let{gl:O,camera:k,scene:A,size:j,raycaster:N,events:P,viewport:te}=w(),[F]=M.useState(()=>document.createElement(x)),L=M.useRef(null),R=M.useRef(null),z=M.useRef(0),B=M.useRef([0,0]),V=M.useRef(null),H=M.useRef(null),U=c?.current||P.connected||O.domElement.parentNode,W=M.useRef(null),G=M.useRef(!1),K=M.useMemo(()=>f&&f!==`blending`||Array.isArray(f)&&f.length&&le(f[0]),[f]);M.useLayoutEffect(()=>{let e=O.domElement;f&&f===`blending`?(e.style.zIndex=`${Math.floor(v[0]/2)}`,e.style.position=`absolute`,e.style.pointerEvents=`none`):(e.style.zIndex=null,e.style.position=null,e.style.pointerEvents=null)},[f]),M.useLayoutEffect(()=>{if(R.current){let e=L.current=ee.createRoot(F);if(A.updateMatrixWorld(),d)F.style.cssText=`position:absolute;top:0;left:0;pointer-events:none;overflow:hidden;`;else{let e=b(R.current,k,j);F.style.cssText=`position:absolute;top:0;left:0;transform:translate3d(${e[0]}px,${e[1]}px,0);transform-origin:0 0;`}return U&&(a?U.prepend(F):U.appendChild(F)),()=>{U&&U.removeChild(F),e.unmount()}}},[U,d]),M.useLayoutEffect(()=>{S&&(F.className=S)},[S]);let q=M.useMemo(()=>d?{position:`absolute`,top:0,left:0,width:j.width,height:j.height,transformStyle:`preserve-3d`,pointerEvents:`none`}:{position:`absolute`,transform:o?`translate3d(-50%,-50%,0)`:`none`,...s&&{top:-j.height/2,left:-j.width/2,width:j.width,height:j.height},...r},[r,o,s,j,d]),ue=M.useMemo(()=>({position:`absolute`,pointerEvents:T}),[T]);M.useLayoutEffect(()=>{if(G.current=!1,d){var t;(t=L.current)==null||t.render(M.createElement(`div`,{ref:V,style:q},M.createElement(`div`,{ref:H,style:ue},M.createElement(`div`,{ref:D,className:i,style:r,children:e}))))}else{var n;(n=L.current)==null||n.render(M.createElement(`div`,{ref:D,style:q,className:i,children:e}))}});let J=M.useRef(!0);C(e=>{if(R.current){k.updateMatrixWorld(),R.current.updateWorldMatrix(!0,!1);let e=d?B.current:b(R.current,k,j);if(d||Math.abs(z.current-k.zoom)>t||Math.abs(B.current[0]-e[0])>t||Math.abs(B.current[1]-e[1])>t){let t=re(R.current,k),n=!1;K&&(Array.isArray(f)?n=f.map(e=>e.current):f!==`blending`&&(n=[A]));let r=J.current;if(n){let e=ie(R.current,k,N,n);J.current=e&&!t}else J.current=!t;r!==J.current&&(p?p(!J.current):F.style.display=J.current?`block`:`none`);let i=Math.floor(v[0]/2),a=f?K?[v[0],i]:[i-1,0]:v;if(F.style.zIndex=`${oe(R.current,k,a)}`,d){let[e,t]=[j.width/2,j.height/2],n=k.projectionMatrix.elements[5]*t,{isOrthographicCamera:r,top:i,left:a,bottom:o,right:s}=k,c=se(k.matrixWorldInverse),d=r?`scale(${n})translate(${I(-(s+a)/2)}px,${I((i+o)/2)}px)`:`translateZ(${n}px)`,f=R.current.matrixWorld;u&&(f=k.matrixWorldInverse.clone().transpose().copyPosition(f).scale(R.current.scale),f.elements[3]=f.elements[7]=f.elements[11]=0,f.elements[15]=1),F.style.width=j.width+`px`,F.style.height=j.height+`px`,F.style.perspective=r?``:`${n}px`,V.current&&H.current&&(V.current.style.transform=`${d}${c}translate(${e}px,${t}px)`,H.current.style.transform=ce(f,1/((l||10)/400)))}else{let t=l===void 0?1:ae(R.current,k)*l;F.style.transform=`translate3d(${e[0]}px,${e[1]}px,0) scale(${t})`}B.current=e,z.current=k.zoom}}if(!K&&W.current&&!G.current){if(d){if(V.current){let e=V.current.children[0];if(e!=null&&e.clientWidth&&e!=null&&e.clientHeight){let{isOrthographicCamera:t}=k;if(t||_)E.scale&&(Array.isArray(E.scale)?E.scale instanceof y?W.current.scale.copy(E.scale.clone().divideScalar(1)):W.current.scale.set(1/E.scale[0],1/E.scale[1],1/E.scale[2]):W.current.scale.setScalar(1/E.scale));else{let t=(l||10)/400,n=e.clientWidth*t,r=e.clientHeight*t;W.current.scale.set(n,r,1)}G.current=!0}}}else{let t=F.children[0];if(t!=null&&t.clientWidth&&t!=null&&t.clientHeight){let e=1/te.factor,n=t.clientWidth*e,r=t.clientHeight*e;W.current.scale.set(n,r,1),G.current=!0}W.current.lookAt(e.camera.position)}}});let Y=M.useMemo(()=>({vertexShader:d?void 0:`
          /*
            This shader is from the THREE's SpriteMaterial.
            We need to turn the backing plane into a Sprite
            (make it always face the camera) if "transfrom"
            is false.
          */
          #include <common>

          void main() {
            vec2 center = vec2(0., 1.);
            float rotation = 0.0;

            // This is somewhat arbitrary, but it seems to work well
            // Need to figure out how to derive this dynamically if it even matters
            float size = 0.03;

            vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
            vec2 scale;
            scale.x = length( vec3( modelMatrix[ 0 ].x, modelMatrix[ 0 ].y, modelMatrix[ 0 ].z ) );
            scale.y = length( vec3( modelMatrix[ 1 ].x, modelMatrix[ 1 ].y, modelMatrix[ 1 ].z ) );

            bool isPerspective = isPerspectiveMatrix( projectionMatrix );
            if ( isPerspective ) scale *= - mvPosition.z;

            vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale * size;
            vec2 rotatedPosition;
            rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
            rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
            mvPosition.xy += rotatedPosition;

            gl_Position = projectionMatrix * mvPosition;
          }
      `,fragmentShader:`
        void main() {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        }
      `}),[d]);return M.createElement(`group`,n({},E,{ref:R}),f&&!K&&M.createElement(`mesh`,{castShadow:m,receiveShadow:h,ref:W},_||M.createElement(`planeGeometry`,null),g||M.createElement(`shaderMaterial`,{side:2,vertexShader:Y.vertexShader,fragmentShader:Y.fragmentShader})))}),z=Object.defineProperty,B=(e,t,n)=>t in e?z(e,t,{enumerable:!0,configurable:!0,writable:!0,value:n}):e[t]=n,V=(e,t,n)=>(B(e,typeof t==`symbol`?t:t+``,n),n),H=(()=>{let e={uniforms:{turbidity:{value:2},rayleigh:{value:1},mieCoefficient:{value:.005},mieDirectionalG:{value:.8},sunPosition:{value:new y},up:{value:new y(0,1,0)}},vertexShader:`
      uniform vec3 sunPosition;
      uniform float rayleigh;
      uniform float turbidity;
      uniform float mieCoefficient;
      uniform vec3 up;

      varying vec3 vWorldPosition;
      varying vec3 vSunDirection;
      varying float vSunfade;
      varying vec3 vBetaR;
      varying vec3 vBetaM;
      varying float vSunE;

      // constants for atmospheric scattering
      const float e = 2.71828182845904523536028747135266249775724709369995957;
      const float pi = 3.141592653589793238462643383279502884197169;

      // wavelength of used primaries, according to preetham
      const vec3 lambda = vec3( 680E-9, 550E-9, 450E-9 );
      // this pre-calcuation replaces older TotalRayleigh(vec3 lambda) function:
      // (8.0 * pow(pi, 3.0) * pow(pow(n, 2.0) - 1.0, 2.0) * (6.0 + 3.0 * pn)) / (3.0 * N * pow(lambda, vec3(4.0)) * (6.0 - 7.0 * pn))
      const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );

      // mie stuff
      // K coefficient for the primaries
      const float v = 4.0;
      const vec3 K = vec3( 0.686, 0.678, 0.666 );
      // MieConst = pi * pow( ( 2.0 * pi ) / lambda, vec3( v - 2.0 ) ) * K
      const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );

      // earth shadow hack
      // cutoffAngle = pi / 1.95;
      const float cutoffAngle = 1.6110731556870734;
      const float steepness = 1.5;
      const float EE = 1000.0;

      float sunIntensity( float zenithAngleCos ) {
        zenithAngleCos = clamp( zenithAngleCos, -1.0, 1.0 );
        return EE * max( 0.0, 1.0 - pow( e, -( ( cutoffAngle - acos( zenithAngleCos ) ) / steepness ) ) );
      }

      vec3 totalMie( float T ) {
        float c = ( 0.2 * T ) * 10E-18;
        return 0.434 * c * MieConst;
      }

      void main() {

        vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
        vWorldPosition = worldPosition.xyz;

        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        gl_Position.z = gl_Position.w; // set z to camera.far

        vSunDirection = normalize( sunPosition );

        vSunE = sunIntensity( dot( vSunDirection, up ) );

        vSunfade = 1.0 - clamp( 1.0 - exp( ( sunPosition.y / 450000.0 ) ), 0.0, 1.0 );

        float rayleighCoefficient = rayleigh - ( 1.0 * ( 1.0 - vSunfade ) );

      // extinction (absorbtion + out scattering)
      // rayleigh coefficients
        vBetaR = totalRayleigh * rayleighCoefficient;

      // mie coefficients
        vBetaM = totalMie( turbidity ) * mieCoefficient;

      }
    `,fragmentShader:`
      varying vec3 vWorldPosition;
      varying vec3 vSunDirection;
      varying float vSunfade;
      varying vec3 vBetaR;
      varying vec3 vBetaM;
      varying float vSunE;

      uniform float mieDirectionalG;
      uniform vec3 up;

      const vec3 cameraPos = vec3( 0.0, 0.0, 0.0 );

      // constants for atmospheric scattering
      const float pi = 3.141592653589793238462643383279502884197169;

      const float n = 1.0003; // refractive index of air
      const float N = 2.545E25; // number of molecules per unit volume for air at 288.15K and 1013mb (sea level -45 celsius)

      // optical length at zenith for molecules
      const float rayleighZenithLength = 8.4E3;
      const float mieZenithLength = 1.25E3;
      // 66 arc seconds -> degrees, and the cosine of that
      const float sunAngularDiameterCos = 0.999956676946448443553574619906976478926848692873900859324;

      // 3.0 / ( 16.0 * pi )
      const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
      // 1.0 / ( 4.0 * pi )
      const float ONE_OVER_FOURPI = 0.07957747154594767;

      float rayleighPhase( float cosTheta ) {
        return THREE_OVER_SIXTEENPI * ( 1.0 + pow( cosTheta, 2.0 ) );
      }

      float hgPhase( float cosTheta, float g ) {
        float g2 = pow( g, 2.0 );
        float inverse = 1.0 / pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 );
        return ONE_OVER_FOURPI * ( ( 1.0 - g2 ) * inverse );
      }

      void main() {

        vec3 direction = normalize( vWorldPosition - cameraPos );

      // optical length
      // cutoff angle at 90 to avoid singularity in next formula.
        float zenithAngle = acos( max( 0.0, dot( up, direction ) ) );
        float inverse = 1.0 / ( cos( zenithAngle ) + 0.15 * pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 ) );
        float sR = rayleighZenithLength * inverse;
        float sM = mieZenithLength * inverse;

      // combined extinction factor
        vec3 Fex = exp( -( vBetaR * sR + vBetaM * sM ) );

      // in scattering
        float cosTheta = dot( direction, vSunDirection );

        float rPhase = rayleighPhase( cosTheta * 0.5 + 0.5 );
        vec3 betaRTheta = vBetaR * rPhase;

        float mPhase = hgPhase( cosTheta, mieDirectionalG );
        vec3 betaMTheta = vBetaM * mPhase;

        vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );
        Lin *= mix( vec3( 1.0 ), pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - dot( up, vSunDirection ), 5.0 ), 0.0, 1.0 ) );

      // nightsky
        float theta = acos( direction.y ); // elevation --> y-axis, [-pi/2, pi/2]
        float phi = atan( direction.z, direction.x ); // azimuth --> x-axis [-pi/2, pi/2]
        vec2 uv = vec2( phi, theta ) / vec2( 2.0 * pi, pi ) + vec2( 0.5, 0.0 );
        vec3 L0 = vec3( 0.1 ) * Fex;

      // composition + solar disc
        float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );
        L0 += ( vSunE * 19000.0 * Fex ) * sundisk;

        vec3 texColor = ( Lin + L0 ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 );

        vec3 retColor = pow( texColor, vec3( 1.0 / ( 1.2 + ( 1.2 * vSunfade ) ) ) );

        gl_FragColor = vec4( retColor, 1.0 );

      #include <tonemapping_fragment>
      #include <${T>=154?`colorspace_fragment`:`encodings_fragment`}>

      }
    `},t=new b({name:`SkyShader`,fragmentShader:e.fragmentShader,vertexShader:e.vertexShader,uniforms:v.clone(e.uniforms),side:1,depthWrite:!1});class n extends p{constructor(){super(new l(1,1,1),t)}}return V(n,`SkyShader`,e),V(n,`material`,t),n})();function U(e,t,n=new y){let r=Math.PI*(e-.5),i=2*Math.PI*(t-.5);return n.x=Math.cos(i),n.y=Math.sin(r),n.z=Math.sin(i),n}var W=M.forwardRef(({inclination:e=.6,azimuth:t=.1,distance:r=1e3,mieCoefficient:i=.005,mieDirectionalG:a=.8,rayleigh:o=.5,turbidity:s=10,sunPosition:c=U(e,t),...l},u)=>{let d=M.useMemo(()=>new y().setScalar(r),[r]),[f]=M.useState(()=>new H);return M.createElement(`primitive`,n({object:f,ref:u,"material-uniforms-mieCoefficient-value":i,"material-uniforms-mieDirectionalG-value":a,"material-uniforms-rayleigh-value":o,"material-uniforms-sunPosition-value":c,"material-uniforms-turbidity-value":s,scale:d},l))}),G=s(),K=typeof window<`u`&&typeof window.matchMedia==`function`&&window.matchMedia(`(pointer: coarse)`).matches,q=K?[1,1.5]:[1,1.75],ue=K?[1024,1024]:[2048,2048],J=3.4,Y=7.2,de=24,fe=8,pe=.6,X=e=>e.obstacleColor,Z=e=>e.foliage,me={pine:[{geometry:()=>new m(.22,.32,1.8,6),color:X,offset:[0,.9,0]},{geometry:()=>new f(1.5,2.4,7),color:Z,offset:[0,2.6,0]},{geometry:()=>new f(1.2,2,7),color:Z,offset:[0,3.7,0],scale:[.75,.75,.75]}],snowPine:[{geometry:()=>new m(.22,.32,1.8,6),color:X,offset:[0,.9,0]},{geometry:()=>new f(1.5,2.4,7),color:Z,offset:[0,2.6,0]},{geometry:()=>new f(1.2,2,7),color:()=>`#f4f8fc`,offset:[0,3.7,0],scale:[.75,.75,.75]}],cactus:[{geometry:()=>new m(.34,.38,2.8,8),color:X,offset:[0,1.4,0]},{geometry:()=>new m(.2,.22,1.1,7),color:X,offset:[.55,1.7,0]},{geometry:()=>new m(.18,.2,.9,7),color:X,offset:[-.5,1.2,0]}],deadTree:[{geometry:()=>new m(.12,.3,3.4,5),color:X,offset:[0,1.7,0],tilt:[.06,0,.05]},{geometry:()=>new m(.05,.12,1.5,4),color:X,offset:[.45,2.6,0],tilt:[0,0,-.9]},{geometry:()=>new m(.04,.1,1.2,4),color:X,offset:[-.4,2.1,.1],tilt:[.2,0,1]}],pillar:[{geometry:()=>new l(1,4.2,1),color:X,offset:[0,2.1,0]},{geometry:()=>new l(1.35,.35,1.35),color:X,offset:[0,4.3,0]},{geometry:()=>new l(1.35,.35,1.35),color:X,offset:[0,.17,0]}],brokenPillar:[{geometry:()=>new m(.5,.55,3,10),color:X,offset:[0,1.5,0],varyHeight:!0},{geometry:()=>new l(1.3,.3,1.3),color:X,offset:[0,.15,0]}]};function he({map:e}){let t=k[e.theme],n=me[t.obstacle];return(0,G.jsx)(`group`,{children:n.map((n,r)=>(0,G.jsx)(ge,{map:e,part:n,theme:t},`${e.theme}-${r}`))})}function ge({map:e,part:t,theme:n}){let r=(0,M.useRef)(null),i=(0,M.useMemo)(t.geometry,[t]);return(0,M.useLayoutEffect)(()=>{let i=new S,a=new d;e.trees.forEach((e,o)=>{let s=t.varyHeight?.35+(e.hue+.05)/.09*.9:1,[c,l,u]=t.offset,d=Math.cos(e.rotation),f=Math.sin(e.rotation);i.position.set(e.x+(c*d+u*f)*e.scale,l*e.scale*(t.varyHeight?s:1),e.z+(-c*f+u*d)*e.scale);let[p,m,h]=t.tilt??[0,0,0];i.rotation.set(p,e.rotation+m,h);let[g,_,v]=t.scale??[1,1,1];i.scale.set(g*e.scale,_*e.scale*s,v*e.scale),i.updateMatrix(),r.current?.setMatrixAt(o,i.matrix),a.set(t.color(n)).offsetHSL(e.hue*.5,0,e.hue),r.current?.setColorAt(o,a)}),r.current&&(r.current.instanceMatrix.needsUpdate=!0,r.current.instanceColor&&(r.current.instanceColor.needsUpdate=!0),r.current.computeBoundingSphere())},[e,t,n]),(0,G.jsx)(`instancedMesh`,{ref:r,args:[i,void 0,e.trees.length],castShadow:!0,receiveShadow:!0,children:(0,G.jsx)(`meshStandardMaterial`,{roughness:.95,flatShading:!0})})}function _e({map:e}){let t=(0,M.useRef)(null);return(0,M.useLayoutEffect)(()=>{let n=new S;e.rocks.forEach((e,r)=>{n.position.set(e.x,e.scale*.35,e.z),n.rotation.set(...e.rotation),n.scale.set(e.scale,e.scale*.7,e.scale),n.updateMatrix(),t.current?.setMatrixAt(r,n.matrix)}),t.current&&(t.current.instanceMatrix.needsUpdate=!0,t.current.computeBoundingSphere())},[e]),(0,G.jsxs)(`instancedMesh`,{ref:t,args:[void 0,void 0,e.rocks.length],castShadow:!0,receiveShadow:!0,children:[(0,G.jsx)(`dodecahedronGeometry`,{args:[1,0]}),(0,G.jsx)(`meshStandardMaterial`,{color:k[e.theme].rock,roughness:1,flatShading:!0})]})}function ve({map:e}){let t=e.halfSize*2,n=k[e.theme];return(0,G.jsxs)(`group`,{children:[(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,receiveShadow:!0,children:[(0,G.jsx)(`planeGeometry`,{args:[t+40,t+40]}),(0,G.jsx)(`meshStandardMaterial`,{color:n.ground,roughness:1})]}),e.patches.map((e,t)=>(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,position:[e.x,.01+t*4e-4,e.z],receiveShadow:!0,children:[(0,G.jsx)(`circleGeometry`,{args:[e.radius,18]}),(0,G.jsx)(`meshStandardMaterial`,{color:new d(n.patch).offsetHSL(0,0,e.shade),roughness:1})]},t)),e.pools.map((e,t)=>(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,position:[e.x,.03,e.z],children:[(0,G.jsx)(`circleGeometry`,{args:[e.radius,24]}),(0,G.jsx)(`meshStandardMaterial`,{color:n.water??`#2e4a48`,roughness:.15,metalness:.3,transparent:!0,opacity:.9})]},`pool-${t}`)),(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,"position-y":.02,receiveShadow:!0,children:[(0,G.jsx)(`circleGeometry`,{args:[5.5,32]}),(0,G.jsx)(`meshStandardMaterial`,{color:n.clearing,roughness:1})]}),(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,"position-y":.025,children:[(0,G.jsx)(`ringGeometry`,{args:[5.2,5.5,48]}),(0,G.jsx)(`meshStandardMaterial`,{color:`#6b5a3d`,roughness:1})]}),(0,G.jsxs)(`mesh`,{"position-y":.4,children:[(0,G.jsx)(`boxGeometry`,{args:[t,.8,t]}),(0,G.jsx)(`meshBasicMaterial`,{color:`#d9a441`,wireframe:!0,transparent:!0,opacity:.06})]})]})}function ye({appearance:e,map:t,keys:n,stick:r,state:i,preview:a,locomotion:o,onLocomotion:s,creatures:c}){let l=(0,M.useRef)(null),u=w(e=>e.camera),d=(0,M.useMemo)(()=>new y,[]),f=(0,M.useMemo)(()=>new y,[]),p=(0,M.useMemo)(()=>new y,[]),m=(0,M.useRef)(o);C(({clock:e},a)=>{let o=Math.min(a,.05),h=n.current,g=e.elapsedTime<i.busyUntil;u.getWorldDirection(d),d.y=0,d.normalize(),f.crossVectors(d,new y(0,1,0)),p.set(0,0,0);let{x:_,y:v}=r.current,b=Math.hypot(_,v),x=i.moveBudget===null||i.moveBudget>.01;!g&&x&&((h.has(`KeyW`)||h.has(`ArrowUp`))&&p.add(d),(h.has(`KeyS`)||h.has(`ArrowDown`))&&p.sub(d),(h.has(`KeyD`)||h.has(`ArrowRight`))&&p.add(f),(h.has(`KeyA`)||h.has(`ArrowLeft`))&&p.sub(f),b>0&&p.addScaledVector(d,v).addScaledVector(f,_));let S=p.lengthSq()>1e-6,C=S&&(h.has(`ShiftLeft`)||h.has(`ShiftRight`)||b>=.85);if(S){let e=(C?Y:J)*i.speedMultiplier*o;i.moveBudget!==null&&(e=Math.min(e,i.moveBudget)),p.normalize().multiplyScalar(e);let n=c.filter(e=>!e.dead).map(e=>({x:e.position[0],z:e.position[2],radius:A})),[r,a]=O(i.position.x+p.x,i.position.z+p.z,pe,n),[s,l]=D(r,a,pe,t);i.moveBudget!==null&&(i.moveBudget=Math.max(0,i.moveBudget-Math.hypot(s-i.position.x,l-i.position.z))),i.position.x=s,i.position.z=l,i.yaw=Q(i.yaw,Math.atan2(p.x,p.z),o*12)}else if(i.faceTarget){let e=Math.atan2(i.faceTarget.x-i.position.x,i.faceTarget.z-i.position.z);i.yaw=Q(i.yaw,e,o*14)}let w=i.position.y<=1e-4;i.jumpRequested&&w&&!g&&(i.velocityY=fe),i.jumpRequested=!1,(!w||i.velocityY>0)&&(i.velocityY-=de*o,i.position.y=Math.max(0,i.position.y+i.velocityY*o),i.position.y===0&&(i.velocityY=0)),l.current&&(l.current.position.copy(i.position),l.current.rotation.y=i.yaw);let T=C?`run`:S?`walk`:`idle`;T!==m.current&&(m.current=T,s(T))});let h=o===`run`?`Running_A`:o===`walk`?`Walking_A`:void 0;return(0,G.jsxs)(`group`,{ref:l,children:[(0,G.jsx)(E,{appearance:e,preview:a,...h?{idleClip:h}:{}}),(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,"position-y":.03,children:[(0,G.jsx)(`ringGeometry`,{args:[.75,.9,32]}),(0,G.jsx)(`meshBasicMaterial`,{color:`#f3c868`,transparent:!0,opacity:.65,toneMapped:!1})]})]})}function Q(e,t,n){let r=t-e;for(;r>Math.PI;)r-=Math.PI*2;for(;r<-Math.PI;)r+=Math.PI*2;return e+Math.sign(r)*Math.min(Math.abs(r),n)}function be({state:e}){let t=w(e=>e.controls),n=w(e=>e.camera),r=(0,M.useRef)(new y),i=(0,M.useRef)(!1);return C(()=>{if(!t)return;let a=e.position;i.current||=(r.current.copy(a),!0);let o=a.x-r.current.x,s=a.z-r.current.z;n.position.x+=o,n.position.z+=s,t.target.set(a.x,1.4,a.z),t.update(),r.current.copy(a)}),null}var xe=.0028,Se=.3;function Ce({active:e,targets:t,onSelectTarget:n}){let r=w(e=>e.controls),i=w(e=>e.camera),a=(0,M.useRef)(t);a.current=t;let o=(0,M.useRef)(n);return o.current=n,(0,M.useEffect)(()=>{if(!e||!r)return;let t=new y,n=new g,s=new y,c=e=>{t.copy(i.position).sub(r.target),n.setFromVector3(t),n.theta-=e.movementX*xe,n.phi=x.clamp(n.phi-e.movementY*xe,r.minPolarAngle,r.maxPolarAngle),t.setFromSpherical(n),i.position.copy(r.target).add(t),i.lookAt(r.target)},l=e=>{if(e.button!==0)return;let t=null;for(let e of a.current){if(e.dead||(s.set(e.position[0],1.2,e.position[2]).project(i),s.z>1))continue;let n=Math.hypot(s.x,s.y);n<=Se&&(!t||n<t.distance)&&(t={id:e.id,distance:n})}t&&o.current(t.id)};return document.addEventListener(`mousemove`,c),document.addEventListener(`mousedown`,l),()=>{document.removeEventListener(`mousemove`,c),document.removeEventListener(`mousedown`,l)}},[e,r,i]),null}function we(e){return{onPointerDown:t=>{t.nativeEvent.pointerType!==`touch`&&(t.stopPropagation(),e())},onClick:t=>{t.stopPropagation(),e()}}}var Te=700,Ee=.7,De=.5,Oe=1.5,ke=new y,Ae=new y;function je(e,t,n,r){e.updateWorldMatrix(!0,!1),ke.setFromMatrixPosition(e.matrixWorld),Ae.setFromMatrixPosition(t.matrixWorld);let i=Math.max(.01,ke.distanceTo(Ae)),a=t instanceof h?t.fov:50,o=x.clamp(n/Te,Ee,1),s=r*o/(2*Math.tan(x.degToRad(a)/2)*i);return x.clamp(s,De,Oe*o)}function $({position:e,distanceFactor:t,zIndexRange:n,children:r}){let i=(0,M.useRef)(null),a=(0,M.useRef)(null),o=(0,M.useRef)(0),s=w(e=>e.get),c=(0,M.useCallback)(e=>{a.current=e;let n=i.current;if(!e||!n){o.current=0;return}let{camera:r,size:c}=s();o.current=je(n,r,c.height,t),e.style.transform=`scale(${o.current.toFixed(3)})`},[s,t]);return C(({camera:e,size:n})=>{let r=i.current,s=a.current;if(!r||!s)return;let c=je(r,e,n.height,t);Math.abs(c-o.current)<.005||(o.current=c,s.style.transform=`scale(${c.toFixed(3)})`)}),(0,G.jsx)(`group`,{ref:i,position:e,children:(0,G.jsx)(R,{center:!0,zIndexRange:n,style:{pointerEvents:`none`},children:(0,G.jsx)(`div`,{ref:c,className:`world-label`,children:r})})})}var Me={idle:void 0,walk:`Walking_A`,run:`Running_A`};function Ne({peer:e,states:t,preview:n,selected:r,onSelect:i}){let a=(0,M.useRef)(null),[o,s]=(0,M.useState)(`idle`),c=(0,M.useRef)(!1);C((n,r)=>{let i=t.current.get(e.id),l=a.current;if(!i||!l)return;c.current||=(l.position.set(i.x,i.y,i.z),l.rotation.y=i.yaw,!0);let u=1-Math.exp(-r*12);l.position.x+=(i.x-l.position.x)*u,l.position.y+=(i.y-l.position.y)*u,l.position.z+=(i.z-l.position.z)*u,l.rotation.y=Q(l.rotation.y,i.yaw,r*10),i.loco!==o&&s(i.loco)});let l=Me[o];return(0,G.jsxs)(`group`,{ref:a,position:[0,-100,0],children:[(0,G.jsx)(E,{appearance:e.appearance,preview:n,...l?{idleClip:l}:{}}),(0,G.jsx)(`mesh`,{"position-y":1.2,visible:!1,...we(i),children:(0,G.jsx)(`cylinderGeometry`,{args:[.8,.8,2.6,8]})}),(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,"position-y":.03,children:[(0,G.jsx)(`ringGeometry`,{args:[.75,r?1.05:.9,32]}),(0,G.jsx)(`meshBasicMaterial`,{color:r?`#9be37f`:`#6b9bff`,transparent:!0,opacity:r?.95:.6,toneMapped:!1})]}),(0,G.jsx)($,{position:[0,3.1,0],distanceFactor:12,zIndexRange:[20,0],children:(0,G.jsxs)(`div`,{className:r?`nameplate ally selected-ally`:`nameplate ally`,children:[(0,G.jsx)(`span`,{className:`nameplate-name`,children:e.name}),(0,G.jsx)(`span`,{className:`nameplate-status`,children:e.heroName})]})})]})}function Pe({target:e,selected:t,onSelect:n}){let r=e.hpMax>0?e.hp/e.hpMax*100:0,i=(0,M.useRef)(null),a=(0,M.useMemo)(()=>new y,[]),[o,s]=(0,M.useState)(!1),c=(0,M.useRef)(!1);(0,M.useLayoutEffect)(()=>{i.current?.position.set(e.position[0],e.position[1],e.position[2]),i.current&&(i.current.rotation.y=e.facing)},[]),C((t,n)=>{let r=i.current;if(!r)return;let o=Math.min(n,.05);a.set(e.position[0],e.position[1],e.position[2]);let l=r.position.distanceTo(a),u=l>.05&&!e.dead;l>12?r.position.copy(a):l>.001&&r.position.lerp(a,Math.min(1,J*o/l));let d=u?Math.atan2(a.x-r.position.x,a.z-r.position.z):e.facing;r.rotation.y=Q(r.rotation.y,d,o*10),u!==c.current&&(c.current=u,s(u))});let l=e.dead?`Death_A_Pose`:o?`Walking_A`:`Idle_Combat`;return(0,G.jsxs)(`group`,{ref:i,children:[(0,G.jsx)(E,{appearance:e.appearance,preview:e.preview,idleClip:l}),(0,G.jsx)(`mesh`,{"position-y":1.2,visible:!1,...we(n),children:(0,G.jsx)(`cylinderGeometry`,{args:[.8,.8,2.6,8]})}),(0,G.jsxs)(`mesh`,{"rotation-x":-Math.PI/2,"position-y":.03,children:[(0,G.jsx)(`ringGeometry`,{args:[.85,1.02,32]}),(0,G.jsx)(`meshBasicMaterial`,{color:t?`#ff6a4d`:`#7a2a20`,transparent:!0,opacity:t?.9:.45,toneMapped:!1})]}),(0,G.jsx)($,{position:[0,3.25,0],distanceFactor:12,zIndexRange:[20,0],children:(0,G.jsxs)(`div`,{className:t?`nameplate selected`:`nameplate`,children:[(0,G.jsx)(`span`,{className:`nameplate-name`,children:e.name}),(0,G.jsx)(`span`,{className:`nameplate-bar`,children:(0,G.jsx)(`span`,{style:{width:`${r}%`}})}),e.statuses.length>0&&(0,G.jsx)(`span`,{className:`nameplate-statuses`,children:e.statuses.map(e=>(0,G.jsxs)(`span`,{style:{color:j[e.statusId].color},children:[j[e.statusId].label,` `,e.turns]},e.statusId))})]})})]})}function Fe({texts:e}){return(0,G.jsx)(G.Fragment,{children:e.map(e=>(0,G.jsx)($,{position:e.position,distanceFactor:11,zIndexRange:[30,0],children:(0,G.jsx)(`span`,{className:`float-text float-${e.tone}`,children:e.text})},e.id))})}function Ie({clockRef:e}){return C(({clock:t})=>{e.current=t.elapsedTime}),null}function Le(){let e=w(e=>e.gl),t=w(e=>e.events.connected);return(0,M.useEffect)(()=>{let n=t instanceof HTMLElement?t:e.domElement,r=e=>{if(e.pointerType!==`touch`)return;let t=e.target;t instanceof Node&&n.contains(t)||e.stopImmediatePropagation()},i=[`pointermove`,`pointerup`,`pointercancel`];for(let e of i)document.addEventListener(e,r);return()=>{for(let e of i)document.removeEventListener(e,r)}},[e,t]),null}function Re({map:e}){let t=(0,M.useMemo)(()=>[...e.trees].sort((e,t)=>Math.hypot(e.x,e.z)-Math.hypot(t.x,t.z)).slice(0,6),[e]);return(0,G.jsxs)(G.Fragment,{children:[t.map((e,t)=>(0,G.jsxs)(`group`,{position:[e.x,2.6*e.scale,e.z],children:[(0,G.jsxs)(`mesh`,{position:[0,0,.62],children:[(0,G.jsx)(`sphereGeometry`,{args:[.14,8,8]}),(0,G.jsx)(`meshBasicMaterial`,{color:`#ffb35c`,toneMapped:!1})]}),(0,G.jsx)(`pointLight`,{position:[0,.2,.9],color:`#ff9a4a`,intensity:12,distance:12,decay:1.8})]},t)),(0,G.jsx)(`pointLight`,{position:[0,4,0],color:`#ffcf9a`,intensity:18,distance:16,decay:1.6})]})}function ze(n){let{map:i,targets:a}=n,o=k[i.theme];return(0,G.jsxs)(r,{className:`arena-canvas`,shadows:!0,dpr:q,camera:{position:[0,6,10],fov:50},onPointerMissed:e=>{e.type===`click`&&e.button===0&&!n.cameraLocked&&n.onSelectTarget(null)},children:[o.outdoor?(0,G.jsx)(W,{sunPosition:[40,30,-20],turbidity:6,rayleigh:1.2,mieCoefficient:.004}):(0,G.jsx)(`color`,{attach:`background`,args:[o.background]}),(0,G.jsx)(`fog`,{attach:`fog`,args:[...o.fog]}),(0,G.jsx)(`hemisphereLight`,{args:[...o.hemisphere]}),!o.outdoor&&(0,G.jsx)(Re,{map:i}),(0,G.jsx)(`directionalLight`,{position:[25,35,-15],color:o.sun[0],intensity:o.sun[1],castShadow:!0,"shadow-mapSize":ue,"shadow-camera-left":-35,"shadow-camera-right":35,"shadow-camera-top":35,"shadow-camera-bottom":-35,"shadow-bias":-5e-4}),(0,G.jsx)(ve,{map:i}),(0,G.jsx)(he,{map:i}),(0,G.jsx)(_e,{map:i}),(0,G.jsx)(t,{position:[0,.03,0],scale:i.halfSize*2,opacity:.35,blur:2,far:4,frames:1}),(0,G.jsxs)(M.Suspense,{fallback:null,children:[(0,G.jsx)(ye,{appearance:n.appearance,map:i,keys:n.keys,stick:n.stick,state:n.player,preview:n.playerPreview,locomotion:n.locomotion,onLocomotion:n.onLocomotion,creatures:n.targets}),n.peers.map(e=>(0,G.jsx)(Ne,{peer:e,states:n.remoteStates,preview:n.remotePreviews[e.id]??null,selected:n.selectedAllyId===e.id,onSelect:()=>!n.cameraLocked&&n.onSelectAlly(e.id)},e.id)),a.map(e=>(0,G.jsx)(Pe,{target:e,selected:e.id===n.selectedTargetId,onSelect:()=>!n.cameraLocked&&n.onSelectTarget(e.id)},`${i.seed}-${i.theme}-${e.id}-${e.name}`))]}),(0,G.jsx)(Fe,{texts:n.floating}),(0,G.jsx)(e,{makeDefault:!0,enablePan:!1,minDistance:5,maxDistance:18,minPolarAngle:.35,maxPolarAngle:1.35,mouseButtons:{MIDDLE:u.DOLLY,RIGHT:u.ROTATE}}),(0,G.jsx)(Ce,{active:n.cameraLocked,targets:a,onSelectTarget:n.onSelectTarget}),(0,G.jsx)(be,{state:n.player}),(0,G.jsx)(Ie,{clockRef:n.clockRef}),(0,G.jsx)(Le,{})]})}export{ze as default};