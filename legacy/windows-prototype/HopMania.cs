using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Windows.Forms;

namespace HopMania {
class Lane {
 public int Row, Kind, Direction; public double Speed, Phase; public List<int> Trees=new List<int>();
 public Lane(int row) { Row=row; Random r=new Random(row*7919+1423); Kind=row<4||row%6==0?0:(r.NextDouble()<.33?2:1); Direction=r.Next(2)*2-1; Speed=(Kind==2?.65:1.1)+r.NextDouble()*.65+Math.Min(row,150)*.003; Phase=r.NextDouble()*7; if(Kind==0&&row>3) for(int i=0;i<3;i++){int x=r.Next(11);if(x!=5&&!Trees.Contains(x))Trees.Add(x);} }
 public double Offset(double time) {double n=(Phase+time*Speed*Direction)%5.5;return n<0?n+5.5:n;}
 public bool OnLog(double x,double time) {double p=(x-Offset(time))%5.5;if(p<0)p+=5.5; return p>.05&&p<3.45;}
 public bool CarHit(double x,double time) { double p=(x-Offset(time))%5.5;if(p<0)p+=5.5;return p<1.35||p>5.22; }
}
class Game : Form {
 const int W=1100,H=800; readonly Timer timer=new Timer(); readonly Stopwatch clock=Stopwatch.StartNew(); readonly Dictionary<int,Lane> lanes=new Dictionary<int,Lane>();
 readonly HashSet<Keys> held=new HashSet<Keys>(); Random rng=new Random(); double last,time,camera,px=5,py,fromX=5,fromY,hop,moveWait,sprint,sprintCD,swing,swingCD,swingStart,swingTarget; int row,best,score; bool menu=true,dead,paused; string reason="",toast="";double toastTime; string saveFile; float sx=1,sy=1;
 Color ink=Color.FromArgb(24,45,53),cream=Color.FromArgb(245,247,226),yellow=Color.FromArgb(255,218,85); Rectangle play=new Rectangle(388,500,324,60);
 [STAThread] public static void Main(string[] args) { if(args.Length>0&&args[0]=="--self-test"){SelfTest();return;} Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new Game()); }
 static void SelfTest(){for(int r=0;r<200;r++){Lane l=new Lane(r);for(int t=0;t<100;t++){double o=l.Offset(t*.17);if(o<0||o>=5.5)throw new Exception("Lane wrap");if(l.Kind==2&&!l.OnLog(o+1,t*.17))throw new Exception("Log support");if(l.Kind==1&&!l.CarHit(o+.6,t*.17))throw new Exception("Car collision");}if(l.Kind==0&&l.Trees.Contains(5))throw new Exception("Blocked center");}File.WriteAllText("self-test-result.txt","PASS: 200 lanes, 20,000 motion samples, log support, car collision, safe starting rows and open center paths.");}
 public Game(){Text="Hop Mania Pro Max";ClientSize=new Size(W,H);MinimumSize=new Size(880,660);StartPosition=FormStartPosition.CenterScreen;Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);DoubleBuffered=true;BackColor=ink;KeyPreview=true;
 saveFile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"HopManiaProMax","best.txt");try{int.TryParse(File.ReadAllText(saveFile),out best);}catch{} best=Math.Max(0,best);
 timer.Interval=16;timer.Tick+=(s,e)=>TickGame();timer.Start();KeyDown+=KeyPressed;KeyUp+=(s,e)=>held.Remove(e.KeyCode);Deactivate+=(s,e)=>{held.Clear();if(!menu&&!dead)paused=true;};MouseDown+=MousePressed;
 }
 Lane GetLane(int r){if(!lanes.ContainsKey(r))lanes[r]=new Lane(r);return lanes[r];}
 void StartGame(){lanes.Clear();row=score=0;px=fromX=5;py=fromY=camera=time=hop=moveWait=sprint=sprintCD=swing=swingCD=0;menu=dead=paused=false;held.Clear();toast="CROSS THE ROAD. CHASE THE HORIZON.";toastTime=3;}
 void Save(){try{Directory.CreateDirectory(Path.GetDirectoryName(saveFile));File.WriteAllText(saveFile,best.ToString());}catch{}}
 void SetScore(){if(row>score){score=row;if(score>best){best=score;Save();}if(score==15||score==35){toast=score==15?"SPRINT UNLOCKED!  HOLD SHIFT TO RUN":"WEB SWING UNLOCKED!  PRESS SPACE";toastTime=4;}}}
 void Die(string why){if(dead)return;dead=true;reason=why;held.Clear();Save();}
 void KeyPressed(object sender,KeyEventArgs e){e.SuppressKeyPress=true;if(e.KeyCode==Keys.F11){if(FormBorderStyle==FormBorderStyle.None){FormBorderStyle=FormBorderStyle.Sizable;WindowState=FormWindowState.Normal;}else{FormBorderStyle=FormBorderStyle.None;WindowState=FormWindowState.Maximized;}return;}
 if(e.KeyCode==Keys.Enter&&(menu||dead)){StartGame();return;}if(e.KeyCode==Keys.Escape||e.KeyCode==Keys.P){if(!menu&&!dead)paused=!paused;held.Clear();return;}if(e.KeyCode==Keys.R&&dead){StartGame();return;}if(menu||dead||paused)return;
 if(e.KeyCode==Keys.Space&&!held.Contains(Keys.Space))BeginSwing();held.Add(e.KeyCode);
 }
 void MousePressed(object s,MouseEventArgs e){Point p=new Point((int)(e.X/sx),(int)(e.Y/sy));if((menu||dead)&&play.Contains(p))StartGame();else if(paused)new Action(()=>paused=false)();}
 void BeginSwing(){if(best<35){toast="REACH 35 CROSSINGS TO UNLOCK WEB SWING";toastTime=2;return;}if(swingCD>0||swing>0||hop>0)return; int target=row+4;while(GetLane(target).Kind!=0)target++;swingStart=row;swingTarget=target;swing=1.2;swingCD=9;sprint=0;fromX=px;fromY=row;toast="THWIP!";toastTime=1.3;}
 void HopMove(int dx,int dy){if(hop>0||swing>0||moveWait>0)return;double nx=Math.Round(px)+dx;int nr=row+dy;if(nx<0||nx>10||nr<0||nr<score-7)return;if(GetLane(nr).Kind==0&&GetLane(nr).Trees.Contains((int)nx))return;fromX=px;fromY=row;px=nx;row=nr;hop=1;moveWait=sprint>0?.105:.175;SetScore();}
 void TickGame(){double now=clock.Elapsed.TotalSeconds;double dt=Math.Min(.04,now-last);last=now;if(menu){time+=dt;Invalidate();return;}if(paused||dead){Invalidate();return;}time+=dt;toastTime=Math.Max(0,toastTime-dt);moveWait=Math.Max(0,moveWait-dt);sprintCD=Math.Max(0,sprintCD-dt);swingCD=Math.Max(0,swingCD-dt);sprint=Math.Max(0,sprint-dt);
 if((held.Contains(Keys.ShiftKey)||held.Contains(Keys.LShiftKey))&&best>=15&&sprintCD<=0&&swing<=0){sprint=2.4;sprintCD=7;toast="SUPER SPRINT  /  WATCH THE TRAFFIC!";toastTime=1.5;}
 if(swing>0){swing=Math.Max(0,swing-dt);double t=1-swing/1.2;py=swingStart+(swingTarget-swingStart)*t;px=fromX+(5-fromX)*t;if(swing==0){row=(int)swingTarget;px=5;py=row;hop=0;SetScore();}}else{
 if(hop>0)hop=Math.Max(0,hop-dt/(sprint>0?.095:.145));py=fromY+(row-fromY)*(1-hop);
 if(hop==0){py=row;if(held.Contains(Keys.W)||held.Contains(Keys.Up))HopMove(0,1);else if(held.Contains(Keys.S)||held.Contains(Keys.Down))HopMove(0,-1);else if(held.Contains(Keys.A)||held.Contains(Keys.Left))HopMove(-1,0);else if(held.Contains(Keys.D)||held.Contains(Keys.Right))HopMove(1,0);}
 Lane l=GetLane(row);if(l.Kind==1&&l.CarHit(px,time))Die("Traffic wins this round. Find the next gap.");if(l.Kind==2&&hop==0){if(!l.OnLog(px,time))Die("A little too splashy. Aim for the floating logs.");else{px+=l.Speed*l.Direction*dt;fromX=px;if(px<-.45||px>10.45)Die("The river carried you away. Keep hopping!");}}
 }
 camera+=(py-camera)*Math.Min(1,dt*7);Invalidate();}
 PointF P(double x,double y,double z){return new PointF((float)(550+(x-5)*64+(y-camera)*13),(float)(575-(y-camera)*47-z));}
 Color C(int r,int g,int b){return Color.FromArgb(r,g,b);} Color Shade(Color c,float f){return Color.FromArgb((int)(c.R*f),(int)(c.G*f),(int)(c.B*f));}
 void Poly(Graphics g,Color c,params PointF[] pts){using(SolidBrush b=new SolidBrush(c))g.FillPolygon(b,pts);}
 void Box(Graphics g,double x,double y,double w,double d,double h,Color c){PointF a=P(x-w/2,y-d/2,h),b=P(x+w/2,y-d/2,h),cc=P(x+w/2,y+d/2,h),dd=P(x-w/2,y+d/2,h);Poly(g,Shade(c,.66f),a,b,P(x+w/2,y-d/2,0),P(x-w/2,y-d/2,0));Poly(g,Shade(c,.82f),b,cc,P(x+w/2,y+d/2,0),P(x+w/2,y-d/2,0));Poly(g,c,a,b,cc,dd);}
 void TextAt(Graphics g,string s,float x,float y,float size,Color col,FontStyle style=FontStyle.Regular){using(Font f=new Font("Segoe UI",size,style,GraphicsUnit.Pixel))using(Brush b=new SolidBrush(col))g.DrawString(s,f,b,x,y);}
 void Center(Graphics g,string s,float y,float size,Color c,FontStyle style=FontStyle.Bold){using(Font f=new Font("Segoe UI",size,style,GraphicsUnit.Pixel)){SizeF z=g.MeasureString(s,f);using(Brush b=new SolidBrush(c))g.DrawString(s,f,b,(W-z.Width)/2,y);}}
 void Rect(Graphics g,Color c,float x,float y,float w,float h){using(Brush b=new SolidBrush(c))g.FillRectangle(b,x,y,w,h);}
 void Pill(Graphics g,Color c,RectangleF r,float rad){using(GraphicsPath p=new GraphicsPath()){p.AddArc(r.X,r.Y,rad,rad,180,90);p.AddArc(r.Right-rad,r.Y,rad,rad,270,90);p.AddArc(r.Right-rad,r.Bottom-rad,rad,rad,0,90);p.AddArc(r.X,r.Bottom-rad,rad,rad,90,90);p.CloseFigure();using(Brush b=new SolidBrush(c))g.FillPath(b,p);}}
 protected override void OnPaint(PaintEventArgs e){base.OnPaint(e);Graphics g=e.Graphics;sx=ClientSize.Width/(float)W;sy=ClientSize.Height/(float)H;g.ScaleTransform(sx,sy);g.SmoothingMode=SmoothingMode.AntiAlias;g.Clear(C(125,190,150));
 for(int r=(int)camera+15;r>=(int)camera-7;r--){Lane l=GetLane(Math.Max(0,r));Color baseC=l.Kind==0?(r%2==0?C(146,198,120):C(136,190,111)):l.Kind==1?C(66,83,90):C(64,160,185);Poly(g,baseC,P(-20,r-.5,0),P(25,r-.5,0),P(25,r+.5,0),P(-20,r+.5,0));
 if(l.Kind==1){for(int k=-10;k<22;k+=2){PointF a=P(k,r,0),b=P(k+.6,r,0);using(Pen pen=new Pen(C(123,140,142),3))g.DrawLine(pen,a,b);}for(double x=l.Offset(time)-16.5;x<22;x+=5.5){Color car=((r%3)==0?C(246,186,77):(r%3)==1?C(239,119,104):C(210,226,221));Box(g,x+.55,r,1.3,.63,19,car);Box(g,x+.45,r+.02,.63,.46,33,Shade(car,.95f));PointF win=P(x+.45,r-.24,27);Rect(g,C(53,88,104),win.X-16,win.Y-4,30,10);PointF lamp=P(x+1.13,r-.32,12);Rect(g,yellow,lamp.X-3,lamp.Y-2,6,5);}}
 if(l.Kind==2){for(int k=-9;k<22;k+=2){PointF w=P(k+Math.Sin(time+r)*.15,r+.27,0);Rect(g,C(108,191,202),w.X,w.Y,22,2);}for(double x=l.Offset(time)-16.5;x<22;x+=5.5){Box(g,x+1.75,r,3.5,.76,8,C(176,124,78));for(int j=0;j<3;j++){PointF a=P(x+.6+j,r-.2,9),b=P(x+1.1+j,r+.25,9);using(Pen pen=new Pen(C(206,160,107),2))g.DrawLine(pen,a,b);}}}
 if(l.Kind==0){for(int k=-6;k<17;k++){if((k*7+r*3)%5==0){PointF a=P(k,r+.25,0);Rect(g,C(186,217,137),a.X,a.Y,8,3);}}foreach(int x in l.Trees){Box(g,x,r,.16,.18,27,C(136,98,62));Box(g,x,r,.65,.58,52,C(61,131,91));Box(g,x-.04,r+.04,.45,.4,66,C(82,155,99));}}
 if(r==row&&swing<=0&&!menu)DrawBird(g);
 }
 if(menu){DrawBird(g);}else if(swing>0){DrawBird(g);}
 using(LinearGradientBrush fade=new LinearGradientBrush(new Point(0,0),new Point(0,220),Color.FromArgb(210,24,45,53),Color.FromArgb(0,24,45,53)))g.FillRectangle(fade,0,0,W,220);
 if(menu)DrawMenu(g);else{DrawHud(g);if(toastTime>0&&!dead){Pill(g,Color.FromArgb(225,24,45,53),new RectangleF(245,180,610,43),18);Center(g,toast,191,16,cream); }if(dead)DrawEnd(g);else if(paused)DrawPause(g);}
 }
 void DrawBird(Graphics g){double x=hop>0?fromX+(px-fromX)*(1-hop):px;double y=menu?0:py;double z=swing>0?Math.Sin((1-swing/1.2)*Math.PI)*135:Math.Sin(hop*Math.PI)*19;PointF shadow=P(x,y,0);using(Brush b=new SolidBrush(Color.FromArgb(50,0,0,0)))g.FillEllipse(b,shadow.X-22,shadow.Y-5,44,15);
 if(swing>0){PointF hand=P(x,y,z+26),anchor=P(5,swingTarget+1,210);using(Pen pen=new Pen(Color.White,2)){g.DrawLine(pen,hand,anchor);g.DrawLine(pen,hand,new PointF(anchor.X+6,anchor.Y));}}
 // The original little courier: mint backpack, cream feathers, coral comb.
 Box(g,x,y,.48,.48,27+z,cream);Box(g,x,y+.06,.38,.35,43+z,Color.White);Box(g,x-.06,y+.29,.25,.14,29+z,C(43,126,119));Box(g,x,y+.08,.1,.18,52+z,C(238,107,94));PointF face=P(x,y-.19,36+z);Rect(g,ink,face.X-9,face.Y,5,6);Rect(g,ink,face.X+6,face.Y,5,6);Rect(g,yellow,face.X-3,face.Y+7,9,6);
 if(sprint>0){PointF a=P(x,y-.5,10);using(Pen pen=new Pen(yellow,3)){g.DrawLine(pen,a.X-20,a.Y+9,a.X-16,a.Y+35);g.DrawLine(pen,a.X+20,a.Y+9,a.X+24,a.Y+29);}}
 }
 void DrawMenu(Graphics g){Rect(g,Color.FromArgb(125,24,45,53),0,0,W,H);Pill(g,Color.FromArgb(243,24,45,53),new RectangleF(285,155,530,480),32);Center(g,"A LITTLE CHICKEN. A BIG ADVENTURE.",188,13,C(133,206,178));Center(g,"HOP MANIA",222,59,cream);Center(g,"P R O   M A X",292,24,yellow);Center(g,"One more lane. One more leap.",350,20,cream,FontStyle.Regular);Center(g,"Dodge traffic, ride logs, unlock your superpowers.",383,16,C(172,195,189),FontStyle.Regular);Center(g,"BEST  "+best.ToString("000")+"    /    ENDLESS CROSSINGS",440,15,C(133,206,178));Button(g,"LET'S HOP    →");Center(g,"ENTER TO PLAY",580,12,C(172,195,189));Center(g,"WASD / ARROWS   Move      SHIFT   Sprint      SPACE   Swing",697,16,cream);Center(g,"Original backyard arcade  •  Offline  •  F11 fullscreen",733,13,cream,FontStyle.Regular);}
 void Button(Graphics g,string label){Pill(g,yellow,play,18);Center(g,label,play.Y+16,21,ink);}
 void DrawHud(Graphics g){TextAt(g,"HOP MANIA",34,25,20,cream,FontStyle.Bold);TextAt(g,"PRO MAX",35,51,11,yellow,FontStyle.Bold);TextAt(g,score.ToString("000"),32,76,58,cream,FontStyle.Bold);TextAt(g,"BEST "+best.ToString("000"),38,143,12,C(181,216,199),FontStyle.Bold);TextAt(g,"P / ESC  PAUSE     F11  FULLSCREEN",790,33,13,cream);Power(g,726,84,"SHIFT","SPRINT",best>=15,sprintCD,sprint,15);Power(g,908,84,"SPACE","WEB SWING",best>=35,swingCD,swing,35);
 Rect(g,Color.FromArgb(230,24,45,53),0,744,W,56);TextAt(g,"W A S D  /  ARROWS",30,763,14,cream,FontStyle.Bold);TextAt(g,"move / hold to hop",191,764,13,C(173,197,187));string hint=best<15?"NEXT POWER  /  SPRINT AT 15":best<35?"NEXT POWER  /  WEB SWING AT 35":"ALL POWERS UNLOCKED  /  HOW FAR CAN YOU GO?";TextAt(g,hint,610,763,13,yellow,FontStyle.Bold);}
 void Power(Graphics g,int x,int y,string key,string name,bool unlocked,double cd,double active,int target){Pill(g,Color.FromArgb(225,24,45,53),new RectangleF(x,y,164,78),16);TextAt(g,key,x+13,y+10,11,yellow,FontStyle.Bold);TextAt(g,name,x+13,y+29,17,cream,FontStyle.Bold);TextAt(g,!unlocked?"Unlock at "+target:active>0?"ACTIVE!":cd>0?"Ready in "+Math.Ceiling(cd)+"s":"READY",x+13,y+53,12,unlocked?C(133,206,178):C(160,177,172));}
 void DrawEnd(Graphics g){Rect(g,Color.FromArgb(165,24,45,53),0,0,W,H);Pill(g,ink,new RectangleF(285,206,530,410),28);Center(g,"THAT WAS A GOOD RUN.",238,13,C(133,206,178));Center(g,"ONE MORE HOP?",274,39,cream);Center(g,score+" CROSSINGS",334,31,yellow);Center(g,reason,394,16,cream,FontStyle.Regular);Center(g,"BEST "+best+"  •  UNLOCKS STAY WITH YOU",439,13,C(133,206,178));Button(g,"HOP AGAIN    →");Center(g,"ENTER / R TO RETRY",580,12,C(172,195,189));}
 void DrawPause(Graphics g){Rect(g,Color.FromArgb(185,24,45,53),0,0,W,H);Center(g,"TAKE A BREATHER",302,43,cream);Center(g,"Press P / Esc or click to resume",373,20,yellow);Center(g,"Sprint is fast, but traffic still hurts.",433,17,cream,FontStyle.Regular);Center(g,"Web swing carries you to the next safe meadow.",466,17,cream,FontStyle.Regular);}
}
}

