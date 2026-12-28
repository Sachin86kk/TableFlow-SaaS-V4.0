import * as lucide from "lucide";
import {copyFileSync,writeFileSync,readFileSync} from "node:fs";
for(const font of ["dm-sans","fraunces","manrope","oswald","nunito-sans"]){
  const dir="node_modules/@fontsource-variable/"+font;
  copyFileSync(dir+"/files/"+font+"-latin-wght-normal.woff2","public/ui/"+font+".woff2");
  writeFileSync("public/ui/"+font+"-license.txt",readFileSync(dir+"/LICENSE","utf8").replace(/ +$/gm,""));
}
copyFileSync("node_modules/lucide/LICENSE","public/ui/lucide-license.txt");
const icons={};
for(const name of "ScanLine Globe MapPin Phone ArrowRight ExternalLink Plus Save Camera ChevronRight ChefHat ConciergeBell CookingPot ReceiptText Store LayoutGrid BookOpen Package Table2 ClipboardList Bell Percent ChartColumn Settings Users CreditCard ShieldCheck Menu X ArrowUpRight ArrowLeft Check QrCode LockKeyhole LogOut Utensils Search CirclePlus PanelLeft Restaurant Building2 CircleCheck Clock Pause CircleDollarSign TriangleAlert".split(" ")){
 if(lucide[name])icons[name]=lucide[name];
}
writeFileSync("public/ui/icons.js","// Lucide · see lucide-license.txt\nexport default "+JSON.stringify(icons)+";\n");
