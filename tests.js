// واجهة إدارة اختبارات الحفظ والتجويد، منفصلة عن نقاط التحدي.
let selectedTestStudentId=null;
let selectedTestStudent=null;
let testAdminRows=[];

let testArchiveInitialized=false;
let adminTestStudentSearchValue="";
function normalizeTestStudentCode(value){
 return String(value||"").replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).trim();
}
function filterAdminTestStudentGroups(){
 const input=$("testRegisteredStudentSearch"),host=$("hifzTestAdminList"),empty=$("testRegisteredStudentSearchEmpty");
 if(!host)return;
 const raw=(input?.value||"").trim(),nameQuery=normalizeStudentName(raw),codeQuery=normalizeTestStudentCode(raw);
 let visible=0;
 host.querySelectorAll("[data-test-student-group]").forEach(group=>{
  const name=group.dataset.studentName||"",code=normalizeTestStudentCode(group.dataset.studentCode||"");
  const match=!raw||matchesStudentName(name,nameQuery)||code.includes(codeQuery);
  group.hidden=!match;if(match)visible++;
 });
 if(empty){empty.hidden=visible!==0;empty.textContent=raw?"لا يوجد طالب مسجل في قائمة الاختبارات بهذا الاسم أو الكود.":"لا توجد اختبارات مسندة للطلاب حتى الآن.";}
}
function bindAdminTestStudentSearch(){
 const input=$("testRegisteredStudentSearch");if(!input)return;
 input.value=adminTestStudentSearchValue;
 input.addEventListener("input",()=>{adminTestStudentSearchValue=input.value;filterAdminTestStudentGroups();});
 filterAdminTestStudentGroups();
}

function renderTestAssignmentStatus(){
 const host=$("testExistingAssignments");if(!host)return;
 if(!selectedTestStudentId){host.classList.add("hidden");host.textContent="";return}
 const assigned=testAdminRows.filter(t=>t.student_id===selectedTestStudentId);
 const hifz=assigned.filter(t=>t.test_type==="hifz").map(t=>Number(t.test_number)).sort();
 const tajweed=assigned.some(t=>t.test_type==="tajweed"),labels=[];
 if(hifz.length)labels.push("اختبارات الحفظ: "+hifz.map(n=>n===1?"الأول":"الثاني").join(" و "));
 if(tajweed)labels.push("اختبار التجويد");
 host.textContent=labels.length?"المضاف للطالب في التحدي الحالي: "+labels.join(" · ")+" — تقدر تضيف الاختبار الناقص أو اختبار الحفظ الثاني.":"لم يُضف للطالب أي اختبار في التحدي الحالي.";
 host.classList.remove("hidden");
}
function renderTestStudentSearch(){
 const host=$("testStudentSearchResults"),q=normalizeStudentName($("testStudentSearch").value.trim());
 if(!host)return;
 if(selectedTestStudent){
  host.innerHTML="";
  $("testSelectedStudent").innerHTML="<b>"+esc(selectedTestStudent.full_name)+"</b><span>الكود: "+esc(selectedTestStudent.student_code)+"</span><button type='button' class='history-btn' id='testChangeStudent'>تغيير الطالب</button>";
  $("testSelectedStudent").classList.remove("hidden");$("testAssignBtn").disabled=false;renderTestAssignmentStatus();return;
 }
 $("testSelectedStudent").classList.add("hidden");$("testSelectedStudent").innerHTML="";$("testAssignBtn").disabled=true;
 if(!q){host.innerHTML="<p class='muted-note'>ابدأ بكتابة اسم الطالب أو كوده.</p>";return}
 const code=$("testStudentSearch").value.trim();
 const rows=dashboardStudents.filter(s=>matchesStudentName(s.full_name,q)||String(s.student_code||"").includes(code)).slice(0,12);
 host.innerHTML=rows.length?rows.map(s=>"<button type='button' class='test-student-result' data-test-select='"+s.id+"'><b>"+esc(s.full_name)+"</b><small>الكود: "+esc(s.student_code)+" · المجموعة: "+esc(s.group_level||"غير محددة")+"</small></button>").join(""):"<p class='muted-note'>لم يتم العثور على طالب مطابق.</p>";
}
$("testStudentSearch")?.addEventListener("input",()=>{selectedTestStudent=null;selectedTestStudentId=null;renderTestStudentSearch()});
$("testStudentSearchResults")?.addEventListener("click",async e=>{
 const b=e.target.closest("[data-test-select]");if(!b)return;
 selectedTestStudent=dashboardStudents.find(s=>s.id===b.dataset.testSelect)||null;
 selectedTestStudentId=selectedTestStudent?.id||null;
 await loadAdminTestLists();renderTestStudentSearch();
});
$("testSelectedStudent")?.addEventListener("click",e=>{
 if(e.target.id!=="testChangeStudent")return;
 selectedTestStudent=null;selectedTestStudentId=null;renderTestStudentSearch();
});
$("testAssignBtn")?.addEventListener("click",async()=>{
 try{
  if(!selectedTestStudentId)throw Error("اختَر الطالب الأول.");
  const competition=await activeMonthly();if(!competition)throw Error("ابدأ تحدي الصفوة قبل إسناد الاختبارات.");
  const hifz=Number($("testHifzCount").value),tajweed=$("testAssignTajweed").checked;
  if(hifz===0&&!tajweed)throw Error("اختَر اختبار حفظ أو اختبار تجويد على الأقل.");
  $("testAssignBtn").disabled=true;
  const studentId=selectedTestStudentId;
  const {data,error}=await db.rpc("admin_assign_student_tests",{p_competition_id:competition.id,p_student_id:studentId,p_hifz_count:hifz,p_tajweed:tajweed});
  if(error)throw error;
  const user=await currentAdmin();await writeAudit(user,"assign","student_test",studentId,{competition_id:competition.id,hifz_count:hifz,tajweed,created:data?.created});
  msg("testAdminMessage","تمت إضافة الاختبارات الناقصة للطالب. تقدر تضيف النوع الآخر أو اختبار الحفظ الثاني من غير تكرار.");
  $("testHifzCount").value="0";$("testAssignTajweed").checked=false;
  await loadAdminTestLists();renderTestStudentSearch();
 }catch(error){msg("testAdminMessage","تعذر إسناد الاختبارات: "+error.message,true)}
 finally{$("testAssignBtn").disabled=!selectedTestStudentId}
});

function testTypeName(type){return type==="hifz"?"اختبار الحفظ":"اختبار التجويد"}
function testFinalForAdmin(rows){
 const hifz=rows.filter(t=>t.test_type==="hifz"),tajweed=rows.filter(t=>t.test_type==="tajweed");
 const required=rows[0]?.tajweed_required!==false;
 const calc=test=>{const a=test.attempts||[],first=a.find(x=>Number(x.attempt_number)===1),second=a.find(x=>Number(x.attempt_number)===2),selected=test.extra_attempt_type?second:first;return {complete:!!test.approved_at&&!!first&&(!test.extra_attempt_type||!!second),value:selected?Number(selected.percentage):null}};
 const hv=hifz.map(calc),tv=tajweed.map(calc),hc=hifz.length>0&&hv.every(x=>x.complete&&x.value!==null),tc=tajweed.length>0&&tv.every(x=>x.complete&&x.value!==null);
 const hp=hc?hv.reduce((a,x)=>a+x.value,0)/hv.length:null,tp=tc?tv.reduce((a,x)=>a+x.value,0)/tv.length:null;
 const includeTajweed=tc,complete=hc&&(!required||includeTajweed);
 const overall=complete?(includeTajweed?(hp+tp)/2:hp):null;
 const fmt=v=>v===null?"غير مكتملة":Number(v).toLocaleString("ar-EG",{maximumFractionDigits:2})+"%";
 return {hifz:fmt(hp),tajweed:!tajweed.length&&!required?"غير مطلوب":fmt(tp),overall:fmt(overall),complete};
}
function renderAdminTestCard(test){
 const attempts=test.attempts||[],first=attempts.find(a=>Number(a.attempt_number)===1),second=attempts.find(a=>Number(a.attempt_number)===2);
 const extraType=test.extra_attempt_type==="second_chance"?"فرصة ثانية":test.extra_attempt_type==="improvement"?"تحسين مستوى":"";
 const input=(n,a,disabled=false)=>"<div class='test-attempt-row'><label>المحاولة "+(n===1?"الأولى":"الإضافية")+" <input id='test-percent-"+test.id+"-"+n+"' type='number' min='0' max='100' step='0.01' value='"+(a?Number(a.percentage):"")+"' placeholder='النسبة %' "+(disabled?"disabled":"")+"></label><button type='button' class='secondary' data-test-save='"+test.id+"' data-attempt='"+n+"' "+(disabled?"disabled":"")+">"+(a?"حفظ / تصحيح النسبة":"تسجيل النتيجة")+"</button></div>";
 let extra="";
 if(first&&!test.extra_attempt_type)extra="<div class='test-extra-open'><label>نوع الفرصة الإضافية <select id='test-extra-kind-"+test.id+"'><option value='second_chance'>فرصة ثانية</option><option value='improvement'>تحسين مستوى</option></select></label><button type='button' class='history-btn' data-test-open-extra='"+test.id+"'>فتح الفرصة الإضافية</button></div>";
 else if(test.extra_attempt_type)extra="<p class='test-extra-kind'>الفرصة الإضافية: "+esc(extraType)+"</p>"+input(2,second,false);
 const name=testTypeName(test.test_type)+(test.test_type==="hifz"?" رقم "+test.test_number:"");
 const remove="<button type='button' class='history-btn test-remove-assignment' data-test-remove='"+test.id+"' data-test-has-attempts='"+(attempts.length>0?"true":"false")+"'>إلغاء إسناد الاختبار</button>";
 return "<details class='test-admin-card test-individual-test' data-test-card-id='"+esc(test.id)+"'><summary class='test-admin-title'><b>"+name+"</b><span class='test-approval-state "+(test.approved_at?"is-approved":"")+"'>"+(test.approved_at?"معتمد":"بانتظار الاعتماد")+" · تفاصيل</span></summary><div class='test-admin-card-body'>"+input(1,first,!!test.extra_attempt_type)+extra+remove+"</div></details>";
}
function renderAdminStudentGroup(rows){
 rows.sort((a,b)=>a.test_type===b.test_type?(Number(a.test_number||0)-Number(b.test_number||0)):a.test_type==="hifz"?-1:1);
 const final=testFinalForAdmin(rows),required=rows[0]?.tajweed_required!==false;
 const requiredRows=rows.filter(t=>t.test_type!=="tajweed"||required);
 const ready=test=>{const a=test.attempts||[],first=a.some(x=>Number(x.attempt_number)===1),second=a.some(x=>Number(x.attempt_number)===2);return first&&(!test.extra_attempt_type||second)};
 const allReady=requiredRows.length>0&&requiredRows.every(ready);
 const pending=rows.filter(t=>!t.approved_at&&ready(t)).length;
 const optionalPending=rows.some(t=>t.test_type==="tajweed"&&!required&&!t.approved_at&&!ready(t));
 const details=rows.map(renderAdminTestCard).join("");
 const testsLabel=rows.length.toLocaleString("ar-EG")+" اختبار"+(pending?" · "+pending.toLocaleString("ar-EG")+" جاهز للاعتماد":optionalPending?" · التجويد الاختياري لم يكتمل":" · كلها معتمدة");
 const name=esc(rows[0].student_name),code=esc(rows[0].student_code),studentId=esc(rows[0].student_id);
 const tajweedControl="<div class='test-tajweed-requirement'><label for='test-tajweed-required-"+studentId+"'>حالة التجويد في التحدي ده</label><select id='test-tajweed-required-"+studentId+"'><option value='true' "+(required?"selected":"")+">التجويد مطلوب</option><option value='false' "+(!required?"selected":"")+">التجويد غير مطلوب</option></select><button type='button' class='secondary' data-test-set-tajweed='"+studentId+"'>حفظ الحالة</button><small>تقدر تعدّلها في أي وقت، حتى بعد اعتماد الاختبارات.</small></div>";
 const status=required?"التجويد مطلوب":"التجويد غير مطلوب";
 return "<details class='test-student-group' data-test-student-group='"+studentId+"'><summary class='test-student-summary'><span class='test-student-identity'><b>"+name+"</b><small>الكود: "+code+" · "+testsLabel+" · "+status+"</small></span><span class='test-student-overall'><small>النسبة النهائية</small><b>"+final.overall+"</b></span></summary><div class='test-student-group-body'><div class='test-student-subtotals'><span>الحفظ: <b>"+final.hifz+"</b></span><span>التجويد: <b>"+final.tajweed+"</b></span></div>"+tajweedControl+"<div class='test-student-test-list'>"+details+"</div><button type='button' class='primary test-approve-student-btn' data-test-approve-student='"+studentId+"' "+(!allReady||pending===0?"disabled":"")+">"+(pending===0?"تم اعتماد الاختبارات المطلوبة والمكتملة":"اعتماد الاختبارات المكتملة للطالب ("+pending+")")+"</button></div></details>";
}
async function loadAdminTestLists(){
 const host=$("hifzTestAdminList");if(!host)return;
 try{
  const competition=await activeMonthly();
  if(!competition){
   testAdminRows=[];testFinalRankingRows=[];testFinalRankingFilter='all';$('testFinalRankingSearch').value='';document.querySelectorAll('[data-test-final-filter]').forEach(button=>{const active=button.dataset.testFinalFilter==='all';button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active))});renderTestFinalRanking();
   $("testFinalRankingChallenge").textContent="لا يوجد تحدي نشط؛ قائمة النسب النهائية فارغة حتى يبدأ تحدٍ جديد وتُعتمد نتائجه.";
   host.innerHTML="<p class='muted-note'>لا يوجد تحدي نشط حاليًا. يمكنك مراجعة أرشيف الاختبارات بالأسفل.</p>";
   await loadTestArchiveChallenges();return;
  }
  const {data,error}=await db.rpc("admin_list_student_tests",{p_competition_id:competition.id,p_student_id:null});
  if(error)throw error;
  testAdminRows=data?.tests||[];
  $("testFinalRankingChallenge").textContent="التحدي الحالي: "+(competition.title||"تحدي الصفوة")+" — تظهر النسب بعد اكتمال واعتماد اختبارات الحفظ والتجويد.";
  if(!testAdminRows.length){
   testFinalRankingRows=[];testFinalRankingFilter='all';$('testFinalRankingSearch').value='';document.querySelectorAll('[data-test-final-filter]').forEach(button=>{const active=button.dataset.testFinalFilter==='all';button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active))});renderTestFinalRanking();
   host.innerHTML="<p class='muted-note'>لم يتم إسناد اختبارات للطلاب حتى الآن.</p>";
   renderTestAssignmentStatus();await loadTestArchiveChallenges();return;
  }
  const grouped=new Map();
  testAdminRows.forEach(test=>{if(!grouped.has(test.student_id))grouped.set(test.student_id,[]);grouped.get(test.student_id).push(test)});
  const groups=Array.from(grouped.values()).sort((a,b)=>String(a[0].student_name||"").localeCompare(String(b[0].student_name||""),"ar"));
  host.innerHTML="<div class='test-registered-student-search'><label for='testRegisteredStudentSearch'>ابحث عن طالب في الاختبارات المسجلة</label><input id='testRegisteredStudentSearch' type='search' autocomplete='off' placeholder='اكتب اسم الطالب أو الكود...'><p class='muted-note' id='testRegisteredStudentSearchEmpty' hidden></p></div>"+groups.map(rows=>renderAdminStudentGroup(rows).replace("<details class='test-student-group'","<details data-student-name='"+esc(rows[0].student_name)+"' data-student-code='"+esc(rows[0].student_code)+"' class='test-student-group'")).join("");
  bindAdminTestStudentSearch();
  buildTestFinalRanking(testAdminRows);renderTestAssignmentStatus();await loadTestArchiveChallenges();
 }catch(error){
  testFinalRankingRows=[];renderTestFinalRanking();
  host.innerHTML="<p class='muted-note'>تعذر تحميل الاختبارات: "+esc(error.message)+"</p>";
 }
}

let testFinalRankingRows=[];
let testFinalRankingFilter="all";
function finalTestNumericPercent(rows){
 const hifz=rows.filter(t=>t.test_type==="hifz"),tajweed=rows.filter(t=>t.test_type==="tajweed"),required=rows[0]?.tajweed_required!==false;
 if(!hifz.length)return null;
 const valueFor=test=>{
  const attempts=test.attempts||[],first=attempts.find(a=>Number(a.attempt_number)===1),second=attempts.find(a=>Number(a.attempt_number)===2),chosen=test.extra_attempt_type?second:first;
  if(!test.approved_at||!first||(test.extra_attempt_type&&!second)||!chosen)return null;
  const value=Number(chosen.percentage);
  return Number.isFinite(value)&&value>=0&&value<=100?value:null;
 };
 const hv=hifz.map(valueFor),tv=tajweed.map(valueFor);
 if(hv.some(v=>v===null))return null;
 const hp=hv.reduce((sum,v)=>sum+v,0)/hv.length;
 if(!tajweed.length)return required?null:hp;
 if(tv.some(v=>v===null))return required?null:hp;
 const tp=tv.reduce((sum,v)=>sum+v,0)/tv.length;
 return (hp+tp)/2;
}
function testFinalRankingBand(value){
 if(value>=85&&value<90)return "85";
 if(value>=90&&value<95)return "90";
 if(value>=95&&value<=100)return "95";
 return "";
}
function testFinalRankingVisibleRows(){
 const raw=$("testFinalRankingSearch")?.value.trim()||"",q=normalizeStudentName(raw);
 const code=raw.replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).trim();
 return testFinalRankingRows.filter(row=>{
  const band=testFinalRankingBand(row.final_percent);
  if(testFinalRankingFilter!=="all"&&band!==testFinalRankingFilter)return false;
  if(!q)return true;
  return matchesStudentName(row.full_name,q)||String(row.student_code||"").includes(code);
 });
}
function renderTestFinalRanking(){
 const summary=$("testFinalRankingSummary"),host=$("testFinalRankingResults");if(!summary||!host)return;
 const all=testFinalRankingRows,counts={"85":0,"90":0,"95":0};
 all.forEach(row=>{const band=testFinalRankingBand(row.final_percent);if(band)counts[band]++});
 const highest=all.length?Math.max(...all.map(x=>x.final_percent)):null,fmt=value=>Number(value).toLocaleString("ar-EG",{maximumFractionDigits:2})+"%";
 summary.innerHTML="<article><span>طلاب بنسب نهائية معتمدة</span><strong>"+all.length.toLocaleString("ar-EG")+"</strong></article><article><span>85% – 89%</span><strong>"+counts["85"].toLocaleString("ar-EG")+"</strong></article><article><span>90% – 94%</span><strong>"+counts["90"].toLocaleString("ar-EG")+"</strong></article><article><span>95% – 100%</span><strong>"+counts["95"].toLocaleString("ar-EG")+"</strong></article><article><span>أعلى نسبة</span><strong>"+(highest===null?"—":fmt(highest))+"</strong></article>";
 const rows=testFinalRankingVisibleRows();
 if(!rows.length){host.innerHTML="<p class='muted-note'>"+(all.length?"لا يوجد طلاب مطابقون للبحث أو الفلتر المحدد.":"لا توجد نسب نهائية معتمدة في التحدي الحالي حتى الآن.")+"</p>";return}
 let previous=null,rank=0;
 const body=rows.map((row,i)=>{
  if(i===0||row.final_percent!==previous)rank=i+1;
  previous=row.final_percent;
  return "<tr><td class='test-final-rank'>"+rank.toLocaleString("ar-EG")+"</td><td><button type='button' class='test-final-student-open' data-test-final-open-student='"+esc(row.student_id)+"'>"+esc(row.full_name)+"</button></td><td dir='ltr'>"+esc(row.student_code)+"</td><td>"+esc(row.current_level)+"</td><td>"+esc(row.target_group)+"</td><td class='test-final-percent'>"+fmt(row.final_percent)+"</td></tr>";
 }).join("");
 host.innerHTML="<div class='table-wrap'><table class='test-final-ranking-table'><thead><tr><th>الترتيب</th><th>اسم الطالب</th><th>الكود</th><th>المستوى الحالي</th><th>المجموعة المستهدفة</th><th>النسبة النهائية</th></tr></thead><tbody>"+body+"</tbody></table></div><p class='muted-note test-final-visible-count'>عدد الطلاب في العرض الحالي: "+rows.length.toLocaleString("ar-EG")+"</p>";
}
function buildTestFinalRanking(rows){
 const grouped=new Map();
 (rows||[]).forEach(test=>{if(!grouped.has(test.student_id))grouped.set(test.student_id,[]);grouped.get(test.student_id).push(test)});
 const ranked=[];
 grouped.forEach((tests,studentId)=>{
  const finalPercent=finalTestNumericPercent(tests);if(finalPercent===null)return;
  const student=dashboardStudents.find(s=>String(s.id)===String(studentId)),lifetime=dashboardRanked.find(s=>String(s.student_id)===String(studentId)),points=Number(lifetime?.total_points)||0;
  ranked.push({student_id:studentId,full_name:tests[0].student_name||student?.full_name||"طالب",student_code:tests[0].student_code||student?.student_code||"",current_level:level(points),target_group:student?.group_level||"غير محددة",final_percent:finalPercent});
 });
 ranked.sort((a,b)=>b.final_percent-a.final_percent||String(a.full_name).localeCompare(String(b.full_name),"ar"));
 testFinalRankingRows=ranked;renderTestFinalRanking();
}
$("testFinalRankingSearch")?.addEventListener("input",renderTestFinalRanking);
$("testFinalRankingResults")?.addEventListener("click",e=>{
 const b=e.target.closest("[data-test-final-open-student]");if(!b)return;
 const host=$("hifzTestAdminList"),group=Array.from(host?.querySelectorAll("[data-test-student-group]")||[]).find(el=>el.dataset.testStudentGroup===b.dataset.testFinalOpenStudent);
 if(group){group.open=true;group.scrollIntoView({behavior:"smooth",block:"start"})}
});
document.querySelector(".test-final-ranking-filters")?.addEventListener("click",e=>{
 const b=e.target.closest("[data-test-final-filter]");if(!b)return;
 testFinalRankingFilter=b.dataset.testFinalFilter;
 document.querySelectorAll("[data-test-final-filter]").forEach(button=>{const active=button===b;button.classList.toggle("is-active",active);button.setAttribute("aria-pressed",String(active))});
 renderTestFinalRanking();
});
$("testFinalRankingDownload")?.addEventListener("click",()=>{
 const rows=testFinalRankingVisibleRows();if(!rows.length){msg("testAdminMessage","لا توجد نتائج لتنزيلها.",true);return}
 const safe=value=>{let text=String(value??"");if(/^[=+@-]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
 const csv=[["الترتيب","اسم الطالب","كود الطالب","المستوى الحالي","المجموعة المستهدفة","النسبة النهائية"],...rows.map((row,i)=>[i+1,row.full_name,row.student_code,row.current_level,row.target_group,row.final_percent.toFixed(2)+"%"])]
  .map(line=>line.map(safe).join(",")).join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8;"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="قائمة-النسب-المعتمدة.csv";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
});
async function handleAdminTestAction(e){
 const b=e.target.closest("[data-test-remove],[data-test-save],[data-test-open-extra],[data-test-approve-student],[data-test-set-tajweed]");if(!b)return;
 const studentGroup=b.closest("[data-test-student-group]"),studentGroupId=studentGroup?.dataset.testStudentGroup||null;
 const testCard=b.closest("[data-test-card-id]"),testCardId=testCard?.dataset.testCardId||null;
 const preserveStudentPanel=()=>{
  if(!studentGroupId)return;
  const group=Array.from($("hifzTestAdminList")?.querySelectorAll("[data-test-student-group]")||[]).find(el=>el.dataset.testStudentGroup===studentGroupId);
  if(!group)return;
  group.open=true;
  if(testCardId){const card=Array.from(group.querySelectorAll("[data-test-card-id]")).find(el=>el.dataset.testCardId===testCardId);if(card)card.open=true;}
 };
 try{
  b.disabled=true;
  if(b.hasAttribute("data-test-remove")){
   const id=b.dataset.testRemove,hasAttempts=b.dataset.testHasAttempts==="true";
   if(!confirm("إلغاء إسناد الاختبار لهذا الطالب؟"+(hasAttempts?"\nتنبيه: سيتم حذف المحاولات المسجلة لهذا الاختبار أيضًا.":"")))return;
   const {data,error}=await db.rpc("admin_remove_student_test_assignment",{p_test_id:id});if(error)throw error;
   try{const user=await currentAdmin();await writeAudit(user,"delete","student_test",data?.student_id,{test_type:data?.test_type,test_number:data?.test_number,assignment_removed:true})}catch(auditError){console.warn("Test assignment audit failed",auditError)}
   msg("testAdminMessage","تم إلغاء إسناد الاختبار.");
  }else if(b.hasAttribute("data-test-save")){
   const id=b.dataset.testSave,n=Number(b.dataset.attempt),value=Number($("test-percent-"+id+"-"+n).value);
   if(!Number.isFinite(value)||value<0||value>100)throw Error("اكتب نسبة صحيحة من 0 إلى 100.");
   const {error}=await db.rpc("admin_record_test_attempt",{p_test_id:id,p_attempt_number:n,p_percentage:value});if(error)throw error;
   msg("testAdminMessage","تم حفظ النسبة. راجع النتيجة ثم اعتمد الاختبار.");
  }else if(b.hasAttribute("data-test-open-extra")){
   const id=b.dataset.testOpenExtra,kind=$("test-extra-kind-"+id).value;
   if(!confirm("فتح فرصة إضافية واحدة لهذا الاختبار بنوع: "+(kind==="second_chance"?"فرصة ثانية":"تحسين مستوى")+"؟"))return;
   const {error}=await db.rpc("admin_open_extra_test_attempt",{p_test_id:id,p_attempt_type:kind});if(error)throw error;
   msg("testAdminMessage","تم فتح فرصة إضافية واحدة لهذا الاختبار.");
  }else if(b.hasAttribute("data-test-set-tajweed")){
   const studentId=b.dataset.testSetTajweed,competition=await activeMonthly();if(!competition)throw Error("لا يوجد تحدي نشط.");
   const required=$("test-tajweed-required-"+studentId).value==="true";
   const {error}=await db.rpc("admin_set_student_tajweed_requirement",{p_competition_id:competition.id,p_student_id:studentId,p_tajweed_required:required});if(error)throw error;
   msg("testAdminMessage",required?"تم حفظ حالة التجويد: مطلوب.":"تم حفظ حالة التجويد: غير مطلوب. تم تحديث النسبة النهائية حسب النتائج المسجلة.");
  }else{
   const studentId=b.dataset.testApproveStudent;
   if(!confirm("اعتماد جميع اختبارات هذا الطالب المسجلة والمكتملة؟"))return;
   const competition=await activeMonthly();if(!competition)throw Error("لا يوجد تحدي نشط.");
   const {data,error}=await db.rpc("admin_approve_student_tests",{p_competition_id:competition.id,p_student_id:studentId});if(error)throw error;
   msg("testAdminMessage","تم اعتماد "+Number(data||0).toLocaleString("ar-EG")+" اختبار للطالب دفعة واحدة.");
  }
  await loadAdminTestLists();
  preserveStudentPanel();
 }catch(error){msg("testAdminMessage","تعذر تنفيذ العملية: "+error.message,true)}
 finally{b.disabled=false}
}
$("hifzTestAdminList")?.addEventListener("click",handleAdminTestAction);


function archivedTestFinal(test){
 const attempts=test.attempts||[];
 const first=attempts.find(a=>Number(a.attempt_number)===1);
 const second=attempts.find(a=>Number(a.attempt_number)===2);
 const selected=test.extra_attempt_type?second:first;
 return {complete:!!test.approved_at&&!!first&&(!test.extra_attempt_type||!!second),value:selected?Number(selected.percentage):null};
}
function renderArchivedStudentTests(rows){
 const hifz=rows.filter(t=>t.test_type==="hifz"),tajweed=rows.filter(t=>t.test_type==="tajweed"),required=rows[0]?.tajweed_required!==false;
 const hv=hifz.map(archivedTestFinal),tv=tajweed.map(archivedTestFinal);
 const hc=hifz.length>0&&hv.every(x=>x.complete&&x.value!==null),tc=tajweed.length>0&&tv.every(x=>x.complete&&x.value!==null);
 const hp=hc?hv.reduce((sum,x)=>sum+x.value,0)/hv.length:null,tp=tc?tv.reduce((sum,x)=>sum+x.value,0)/tv.length:null;
 const includeTajweed=tc,oc=hc&&(!required||includeTajweed),op=oc?(includeTajweed?(hp+tp)/2:hp):null,fmt=v=>Number(v).toLocaleString("ar-EG",{maximumFractionDigits:2})+"%";
 const cards=rows.map(test=>{
  const name=test.test_type==="hifz"?"اختبار الحفظ "+test.test_number:"اختبار التجويد";
  const attempts=(test.attempts||[]).map(a=>"<div class='student-test-attempt'><span>"+(Number(a.attempt_number)===1?"المحاولة الأولى":"الفرصة الثانية")+"</span><b>"+fmt(a.percentage)+"</b></div>").join("");
  return "<article class='test-admin-card'><div class='test-admin-title'><b>"+name+"</b><span class='test-approval-state "+(test.approved_at?"is-approved":"")+"'>"+(test.approved_at?"معتمد":"غير معتمد")+"</span></div>"+(attempts||"<p class='muted-note'>لم تُسجل محاولات.</p>")+"</article>";
 }).join("");
 let summary="<div class='student-test-final-summary'><p class='muted-note'>الحفظ: "+(hc?fmt(hp):"غير مكتمل")+" · التجويد: "+(!tajweed.length&&!required?"غير مطلوب":tc?fmt(tp):"غير مكتمل")+"</p>";
 summary+=oc?"<div class='student-hifz-final student-test-overall-final'><span>النسبة النهائية للاختبارات</span><strong>"+fmt(op)+"</strong><small>"+(includeTajweed?"متوسط النسبة النهائية للحفظ والتجويد":"نسبة الحفظ النهائية؛ التجويد غير مطلوب")+"</small></div>":"<p class='muted-note'>النسبة النهائية للاختبارات لم تكتمل قبل اعتماد الاختبارات المطلوبة.</p>";
 summary+="</div>";
 return "<article class='test-admin-card test-archive-student'><div class='test-admin-student'><b>"+esc(rows[0].student_name)+"</b><small>الكود: "+esc(rows[0].student_code)+"</small></div>"+summary+"<div class='student-test-results'>"+cards+"</div></article>";
}
async function loadTestArchiveChallenges(){
 if(testArchiveInitialized)return;
 const select=$("testArchiveCompetition"),host=$("testArchiveResults");if(!select||!host)return;
 try{
  const {data,error}=await db.from("competitions").select("id,title,month_start,month_end,status").neq("status","active").order("created_at",{ascending:false}).limit(30);
  if(error)throw error;
  select.innerHTML=(data||[]).map(c=>"<option value='"+c.id+"'>"+esc(c.title||"تحدي صفوة")+" · "+dateText(c.month_start)+" – "+dateText(c.month_end)+"</option>").join("");
  if(!data?.length){select.innerHTML="<option value=''>لا توجد تحديات مؤرشفة</option>";host.innerHTML="<p class='muted-note'>لا توجد اختبارات مؤرشفة حتى الآن.</p>";testArchiveInitialized=true;return}
  testArchiveInitialized=true;await loadTestArchiveResults();
 }catch(error){host.innerHTML="<p class='muted-note'>تعذر تحميل أرشيف الاختبارات: "+esc(error.message)+"</p>";}
}
async function loadTestArchiveResults(){
 const select=$("testArchiveCompetition"),host=$("testArchiveResults");
 if(!select||!host||!select.value){if(host)host.innerHTML="<p class='muted-note'>اختَر تحديًا مؤرشفًا لعرض نتائجه.</p>";return}
 host.innerHTML="<p class='muted-note'>جاري تحميل أرشيف الاختبارات...</p>";
 try{
  const {data,error}=await db.rpc("admin_list_student_tests",{p_competition_id:select.value,p_student_id:null});if(error)throw error;
  const rows=data?.tests||[];if(!rows.length){host.innerHTML="<p class='muted-note'>لا توجد اختبارات مسجلة في هذا التحدي.</p>";return}
  const grouped=new Map();rows.forEach(test=>{if(!grouped.has(test.student_id))grouped.set(test.student_id,[]);grouped.get(test.student_id).push(test)});
  host.innerHTML="<p class='muted-note'>أرشيف للعرض فقط؛ الاختبارات والمحاولات محفوظة كما كانت وقت إغلاق التحدي.</p>"+Array.from(grouped.values()).map(renderArchivedStudentTests).join("");
 }catch(error){host.innerHTML="<p class='muted-note'>تعذر عرض الأرشيف: "+esc(error.message)+"</p>"}
}
$("testArchiveCompetition")?.addEventListener("change",loadTestArchiveResults);

async function loadStudentTestResults(code){
 const host=$("studentProfile");if(!host)return;
 let panel=host.querySelector(".student-tests-panel");if(panel)panel.remove();
 panel=document.createElement("section");panel.className="student-tests-panel student-progress-card";
 panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>جاري تحميل نتائج الاختبارات...</p>";host.append(panel);
 try{
  const {data,error}=await publicGateway("tests",{p_student_code:code});if(error)throw error;
  const tests=data?.tests||[];
  if(!tests.length){panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>لم يتم إسناد اختبارات لك في تحدي الصفوة الحالي.</p>";return}
  const cards=tests.map(test=>{
   const name=test.test_type==="hifz"?"اختبار الحفظ "+test.test_number:"اختبار التجويد";
   const attempts=(test.attempts||[]).map(a=>"<div class='student-test-attempt'><span>"+(Number(a.attempt_number)===1?"المحاولة الأساسية":"المحاولة الإضافية")+"</span><b>"+Number(a.percentage).toLocaleString("ar-EG")+"%</b></div>").join("");
   return "<article class='student-test-result-card'><div><b>"+name+"</b><small>"+(test.approved?"تم اعتماد النتيجة":"النتيجة قيد الاعتماد")+"</small></div>"+(attempts||"<p class='muted-note'>لم تُسجل نتيجة بعد.</p>")+"</article>";
  }).join("");
  const fmt=value=>Number(value).toLocaleString("ar-EG",{maximumFractionDigits:2})+"%";
  const hasHifz=tests.some(t=>t.test_type==="hifz"),hasTajweed=tests.some(t=>t.test_type==="tajweed");
  let summaries="";
  if(data.hifz_complete&&data.hifz_final_percent!==null)summaries+="<div class='student-hifz-final'><span>النسبة النهائية للحفظ</span><strong>"+fmt(data.hifz_final_percent)+"</strong></div>";
  else if(hasHifz)summaries+="<p class='muted-note'>النسبة النهائية للحفظ هتظهر بعد تسجيل واعتماد كل اختبارات الحفظ، مع احتساب الفرصة الثانية إن وُجدت.</p>";
  if(data.tajweed_complete&&data.tajweed_final_percent!==null)summaries+="<div class='student-hifz-final'><span>النسبة النهائية للتجويد</span><strong>"+fmt(data.tajweed_final_percent)+"</strong></div>";
  else if(hasTajweed)summaries+="<p class='muted-note'>النسبة النهائية للتجويد هتظهر بعد تسجيل واعتماد اختبار التجويد، مع احتساب الفرصة الثانية إن وُجدت.</p>";
  if(data.overall_complete&&data.overall_final_percent!==null)summaries+="<div class='student-hifz-final student-test-overall-final'><span>النسبة النهائية للاختبارات</span><strong>"+fmt(data.overall_final_percent)+"</strong><small>متوسط النسبة النهائية للحفظ والتجويد</small></div>";
  else summaries+="<p class='muted-note'>النسبة النهائية للاختبارات هتظهر بعد إسناد واكتمال واعتماد اختبارات الحفظ والتجويد معًا.</p>";
  panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>كل اختبار مستقل، والفرصة الثانية هي النتيجة المعتمدة إذا كانت موجودة.</p><div class='student-test-results'>"+cards+"</div><div class='student-test-final-summary'>"+summaries+"</div>";
 }catch(error){panel.innerHTML="<h3>نتائج اختبارات الحفظ والتجويد</h3><p class='muted-note'>تعذر تحميل نتائج الاختبارات حاليًا. حاول الاستعلام مرة أخرى.</p>"}
}
