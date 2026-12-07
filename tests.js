// واجهة إدارة اختبارات الحفظ والتجويد، منفصلة عن نقاط التحدي.
let selectedTestStudentId=null;
let selectedTestStudent=null;
let testAdminRows=[];
let testArchiveInitialized=false;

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
 const calc=test=>{const a=test.attempts||[],first=a.find(x=>Number(x.attempt_number)===1),second=a.find(x=>Number(x.attempt_number)===2),selected=test.extra_attempt_type?second:first;return {complete:!!test.approved_at&&!!first&&(!test.extra_attempt_type||!!second),value:selected?Number(selected.percentage):null}};
 const hv=hifz.map(calc),tv=tajweed.map(calc),hc=hifz.length>0&&hv.every(x=>x.complete&&x.value!==null),tc=tajweed.length>0&&tv.every(x=>x.complete&&x.value!==null);
 const hp=hc?hv.reduce((a,x)=>a+x.value,0)/hv.length:null,tp=tc?tv.reduce((a,x)=>a+x.value,0)/tv.length:null,overall=hc&&tc?(hp+tp)/2:null;
 const fmt=v=>v===null?"غير مكتملة":Number(v).toLocaleString("ar-EG",{maximumFractionDigits:2})+"%";
 return {hifz:fmt(hp),tajweed:fmt(tp),overall:fmt(overall),complete:overall!==null};
}
function renderAdminTestCard(test){
 const attempts=test.attempts||[],first=attempts.find(a=>Number(a.attempt_number)===1),second=attempts.find(a=>Number(a.attempt_number)===2);
 const extraType=test.extra_attempt_type==="second_chance"?"فرصة ثانية":test.extra_attempt_type==="improvement"?"تحسين مستوى":"";
 const input=(n,a,disabled=false)=>"<div class='test-attempt-row'><label>المحاولة "+(n===1?"الأولى":"الإضافية")+" <input id='test-percent-"+test.id+"-"+n+"' type='number' min='0' max='100' step='0.01' value='"+(a?Number(a.percentage):"")+"' placeholder='النسبة %' "+(disabled?"disabled":"")+"></label><button type='button' class='secondary' data-test-save='"+test.id+"' data-attempt='"+n+"' "+(disabled?"disabled":"")+">"+(a?"حفظ / تصحيح النسبة":"تسجيل النتيجة")+"</button></div>";
 let extra="";
 if(first&&!test.extra_attempt_type)extra="<div class='test-extra-open'><label>نوع الفرصة الإضافية <select id='test-extra-kind-"+test.id+"'><option value='second_chance'>فرصة ثانية</option><option value='improvement'>تحسين مستوى</option></select></label><button type='button' class='history-btn' data-test-open-extra='"+test.id+"'>فتح الفرصة الإضافية</button></div>";
 else if(test.extra_attempt_type)extra="<p class='test-extra-kind'>الفرصة الإضافية: "+esc(extraType)+"</p>"+input(2,second,false);
 const ready=!!first&&(!test.extra_attempt_type||!!second),name=testTypeName(test.test_type)+(test.test_type==="hifz"?" رقم "+test.test_number:"");
 const remove="<button type='button' class='history-btn test-remove-assignment' data-test-remove='"+test.id+"' data-test-has-attempts='"+(attempts.length>0?"true":"false")+"'>إلغاء إسناد الاختبار</button>";
 return "<details class='test-admin-card test-individual-test'><summary class='test-admin-title'><b>"+name+"</b><span class='test-approval-state "+(test.approved_at?"is-approved":"")+"'>"+(test.approved_at?"معتمد":"بانتظار الاعتماد")+" · تفاصيل</span></summary><div class='test-admin-card-body'>"+input(1,first,!!test.extra_attempt_type)+extra+"<button type='button' class='primary test-approve-btn' data-test-approve='"+test.id+"' "+(!ready||test.approved_at?"disabled":"")+">اعتماد نتيجة الاختبار</button>"+remove+"</div></details>";
}
function renderAdminStudentGroup(rows){
 rows.sort((a,b)=>a.test_type===b.test_type?(Number(a.test_number||0)-Number(b.test_number||0)):a.test_type==="hifz"?-1:1);
 const final=testFinalForAdmin(rows),pending=rows.filter(t=>!t.approved_at).length;
 const details=rows.map(renderAdminTestCard).join("");
 const testsLabel=rows.length.toLocaleString("ar-EG")+" اختبار"+(pending?" · "+pending.toLocaleString("ar-EG")+" بانتظار الاعتماد":" · كلها معتمدة");
 const name=esc(rows[0].student_name),code=esc(rows[0].student_code);
 return "<details class='test-student-group' data-test-student-group='"+esc(rows[0].student_id)+"'><summary class='test-student-summary'><span class='test-student-identity'><b>"+name+"</b><small>الكود: "+code+" · "+testsLabel+"</small></span><span class='test-student-overall'><small>النسبة النهائية</small><b>"+final.overall+"</b></span></summary><div class='test-student-group-body'><div class='test-student-subtotals'><span>الحفظ: <b>"+final.hifz+"</b></span><span>التجويد: <b>"+final.tajweed+"</b></span></div><div class='test-student-test-list'>"+details+"</div></div></details>";
}
async function loadAdminTestLists(){
 const host=$("hifzTestAdminList");if(!host)return;
 try{
  const competition=await activeMonthly();
  if(!competition){
   testAdminRows=[];testFinalRankingRows=[];renderTestFinalRanking();
   $("testFinalRankingChallenge").textContent="لا يوجد تحدي نشط؛ قائمة النسب النهائية فارغة حتى يبدأ تحدٍ جديد وتُعتمد نتائجه.";
   host.innerHTML="<p class='muted-note'>لا يوجد تحدي نشط حاليًا. يمكنك مراجعة أرشيف الاختبارات بالأسفل.</p>";
   await loadTestArchiveChallenges();return;
  }
  const {data,error}=await db.rpc("admin_list_student_tests",{p_competition_id:competition.id,p_student_id:null});
  if(error)throw error;
  testAdminRows=data?.tests||[];
  $("testFinalRankingChallenge").textContent="التحدي الحالي: "+(competition.title||"تحدي الصفوة")+" — تظهر النسب بعد اكتمال واعتماد اختبارات الحفظ والتجويد.";
  if(!testAdminRows.length){
   testFinalRankingRows=[];renderTestFinalRanking();
   host.innerHTML="<p class='muted-note'>لم يتم إسناد اختبارات للطلاب حتى الآن.</p>";
   renderTestAssignmentStatus();await loadTestArchiveChallenges();return;
  }
  const grouped=new Map();
  testAdminRows.forEach(test=>{if(!grouped.has(test.student_id))grouped.set(test.student_id,[]);grouped.get(test.student_id).push(test)});
  const groups=Array.from(grouped.values()).sort((a,b)=>String(a[0].student_name||"").localeCompare(String(b[0].student_name||""),"ar"));
  host.innerHTML=groups.map(renderAdminStudentGroup).join("");
  buildTestFinalRanking(testAdminRows);renderTestAssignmentStatus();await loadTestArchiveChallenges();
 }catch(error){
  testFinalRankingRows=[];renderTestFinalRanking();
  host.innerHTML="<p class='muted-note'>تعذر تحميل الاختبارات: "+esc(error.message)+"</p>";
 }
}
async function handleAdminTestAction(e){
 const b=e.target.closest("[data-test-remove],[data-test-save],[data-test-open-extra],[data-test-approve]");if(!b)return;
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
  }else{
   const id=b.dataset.testApprove;
   if(!confirm("اعتماد النتيجة الحالية لهذا الاختبار؟"))return;
   const {error}=await db.rpc("admin_approve_test",{p_test_id:id});if(error)throw error;
   msg("testAdminMessage","تم اعتماد الاختبار.");
  }
  await loadAdminTestLists();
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
 const hifz=rows.filter(t=>t.test_type==="hifz"),tajweed=rows.filter(t=>t.test_type==="tajweed");
 const hv=hifz.map(archivedTestFinal),tv=tajweed.map(archivedTestFinal);
 const hc=hifz.length>0&&hv.every(x=>x.complete&&x.value!==null),tc=tajweed.length>0&&tv.every(x=>x.complete&&x.value!==null);
 const hp=hc?hv.reduce((sum,x)=>sum+x.value,0)/hv.length:null,tp=tc?tv.reduce((sum,x)=>sum+x.value,0)/tv.length:null;
 const oc=hc&&tc,op=oc?(hp+tp)/2:null,fmt=v=>Number(v).toLocaleString("ar-EG",{maximumFractionDigits:2})+"%";
 const cards=rows.map(test=>{
  const name=test.test_type==="hifz"?"اختبار الحفظ "+test.test_number:"اختبار التجويد";
  const attempts=(test.attempts||[]).map(a=>"<div class='student-test-attempt'><span>"+(Number(a.attempt_number)===1?"المحاولة الأولى":"الفرصة الثانية")+"</span><b>"+fmt(a.percentage)+"</b></div>").join("");
  return "<article class='test-admin-card'><div class='test-admin-title'><b>"+name+"</b><span class='test-approval-state "+(test.approved_at?"is-approved":"")+"'>"+(test.approved_at?"معتمد":"غير معتمد")+"</span></div>"+(attempts||"<p class='muted-note'>لم تُسجل محاولات.</p>")+"</article>";
 }).join("");
 let summary="<div class='student-test-final-summary'><p class='muted-note'>الحفظ: "+(hc?fmt(hp):"غير مكتمل")+" · التجويد: "+(tc?fmt(tp):"غير مكتمل")+"</p>";
 summary+=oc?"<div class='student-hifz-final student-test-overall-final'><span>النسبة النهائية للاختبارات</span><strong>"+fmt(op)+"</strong><small>متوسط النسبة النهائية للحفظ والتجويد</small></div>":"<p class='muted-note'>النسبة النهائية للاختبارات لم تكتمل قبل اعتماد كل اختبارات الحفظ والتجويد.</p>";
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
