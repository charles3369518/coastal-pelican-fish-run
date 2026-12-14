const fs=require('node:fs');
const path=require('node:path');
const e=require('esbuild');
const bundle=e.buildSync({absWorkingDir:__dirname,entryPoints:['main.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:'es2020',legalComments:'none',write:false}).outputFiles[0].text;
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const license=read('node_modules/three/LICENSE').replace(/-->/g,'—>');
const html=read('shell.html').replace('<!-- UI -->',()=>read('ui.html')).replace('<!-- LICENSE -->',()=>`<!-- Three.js license\n${license}\n-->`).replace('/* BUNDLE */',()=>bundle.replace(/<\/script/gi,'<\\/script'));
fs.writeFileSync(path.join(__dirname,'index.html'),html);
console.log(Buffer.byteLength(html));
