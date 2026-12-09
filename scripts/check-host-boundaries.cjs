const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const packages=require('../package.json').kawaikara?.bundles??[];
const directories=packages.map(name=>path.dirname(require.resolve(name+'/package.json')));
const errors=[];
function walk(directory){for(const item of fs.readdirSync(directory,{withFileTypes:true})){
 const file=path.join(directory,item.name);
 if(item.isDirectory()){walk(file);continue;}
 if(!/\.(ts|tsx|js|jsx)$/.test(file))continue;
 const ast=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
 function visit(node){
  const value=node.moduleSpecifier ?? (ts.isCallExpression(node)&&['require','import'].includes(node.expression.getText(ast))?node.arguments[0]:undefined) ?? (ts.isImportTypeNode(node)&&ts.isLiteralTypeNode(node.argument)?node.argument.literal:undefined);
  if(value&&ts.isStringLiteralLike(value)){
   const specifier=value.text,target=path.resolve(path.dirname(file),specifier);
   if(packages.some(name=>specifier===name||specifier.startsWith(name+'/'))||directories.some(directory=>{const relative=path.relative(directory,target);return relative===''||(!relative.startsWith('..')&&!path.isAbsolute(relative));}))errors.push(`${file}: host source imports packaged Bundle implementation ${specifier}`);
  }
  ts.forEachChild(node,visit);
 }
 visit(ast);
}}
walk(path.join(root,'src'));
if(errors.length){console.error(errors.join('\n'));process.exit(1);}
console.log('Host source contains no packaged Bundle implementation imports.');
