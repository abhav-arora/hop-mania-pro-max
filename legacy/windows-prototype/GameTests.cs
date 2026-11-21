using System;
using System.IO;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;
namespace HopMania {
class GameTests {
 static BindingFlags flags=BindingFlags.NonPublic|BindingFlags.Instance;
 static object Get(Game g,string name){return typeof(Game).GetField(name,flags).GetValue(g);}
 static void Set(Game g,string name,object v){typeof(Game).GetField(name,flags).SetValue(g,v);}
 static void Call(Game g,string name,params object[] args){typeof(Game).GetMethod(name,flags).Invoke(g,args);}
 static void Check(bool b,string s){if(!b)throw new Exception(s);}
 static void Step(Game g){Set(g,"last",((Stopwatch)Get(g,"clock")).Elapsed.TotalSeconds-.04);Call(g,"TickGame");}
 [STAThread] public static void Main(){using(Game g=new Game()){
 ((Timer)Get(g,"timer")).Stop();Set(g,"saveFile",Path.Combine(Environment.CurrentDirectory,"test-save.txt"));Set(g,"best",0);Call(g,"StartGame");
 Call(g,"HopMove",0,1);Check((int)Get(g,"row")==1,"Forward move");Check((int)Get(g,"score")==1,"Score");
 Call(g,"StartGame");Call(g,"BeginSwing");Check((double)Get(g,"swing")==0,"Locked swing");
 Set(g,"best",35);Call(g,"BeginSwing");Check((double)Get(g,"swing")>0,"Unlocked swing");int target=(int)(double)Get(g,"swingTarget");Check(target>=4&&new Lane(target).Kind==0,"Safe landing target");
 for(int i=0;i<32;i++)Step(g);Check((int)Get(g,"row")==target&&!(bool)Get(g,"dead"),"Swing landing survives");Call(g,"BeginSwing");Check((double)Get(g,"swing")==0,"Swing cooldown enforced");
 Call(g,"StartGame");Call(g,"KeyPressed",null,new KeyEventArgs(Keys.ShiftKey));Step(g);Check((double)Get(g,"sprint")>0,"Unlocked sprint");
 Set(g,"paused",true);double t=(double)Get(g,"time");Step(g);Check((double)Get(g,"time")==t,"Pause freezes simulation");
 Call(g,"Die","test");Check((bool)Get(g,"dead"),"Death state");Call(g,"StartGame");Check(!(bool)Get(g,"dead")&&(int)Get(g,"score")==0&&(double)Get(g,"sprint")==0,"Clean restart");Check((int)Get(g,"best")==35,"Unlock persists across runs");
 }File.WriteAllText("game-test-result.txt","PASS: movement, score, locked swing, unlocked swing, safe swing landing, cooldown, sprint, pause, death, restart, unlock persistence.");}
}
}
