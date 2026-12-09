(() => {
 "use strict";
 function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
 function render(records,studentId){
  const rows=(records||[]).filter(r=>r.student_id===studentId&&r.status==="completed").sort((a,b)=>new Date(b.completed_at||b.created_at)-new Date(a.completed_at||a.created_at));
  const byType=new Map();rows.forEach(r=>byType.set(r.test_type||"غير محدد",(byType.get(r.test_type||"غير محدد")||0)+1));
  const latest=rows[0],types=[...byType.entries()].map(([k,v])=>esc(k)+" ("+v.toLocaleString("ar-EG")+")").join(" · ")||"لا توجد اختبارات مكتملة";
  const latestText=latest?Number(latest.percentage||0).toLocaleString("ar-EG")+"٪ — "+esc(latest.test_type||"غير محدد")+" — "+new Date(latest.completed_at||latest.created_at).toLocaleDateString("ar-EG"):"لا توجد نتيجة حتى الآن";
  const list=rows.length?rows.map(r=>{
   const id=esc(r.id);
   return "<article class='independent-student-test-row'><div><b>"+esc(r.test_type||"اختبار")+"</b><small>"+esc(r.scope_label||"النطاق غير محدد")+" · "+new Date(r.completed_at||r.created_at).toLocaleString("ar-EG")+"</small><strong>"+Number(r.percentage||0).toLocaleString("ar-EG")+"٪</strong></div><div class='independent-test-row-actions'><button type='button' data-independent-detail='"+id+"'>تفاصيل النتيجة</button><button type='button' data-independent-edit='"+id+"'>تعديل النتيجة</button><button type='button' data-independent-retest='"+id+"'>إعادة الاختبار</button></div><details class='independent-result-detail' id='independent-detail-"+id+"'><summary>بيانات النتيجة المحفوظة</summary><pre>"+esc(JSON.stringify(r.result_data||{},null,2))+"</pre></details></article>";
  }).join(""):"<p class='muted-note'>لا توجد اختبارات مستقلة مكتملة لهذا الطالب.</p>";
  return "<section class='admin-performance-section independent-student-file'><h3>ملف اختبارات الطالب</h3><p class='muted-note'>سجل مستقل تمامًا عن اختبارات التحدي.</p><div class='independent-student-stats'><article><small>عدد الاختبارات المكتملة</small><strong>"+rows.length.toLocaleString("ar-EG")+"</strong></article><article><small>عدد الاختبارات حسب النوع</small><strong>"+types+"</strong></article><article><small>آخر نتيجة</small><strong>"+latestText+"</strong></article></div><div class='independent-student-test-list'>"+list+"</div></section>";
 }
 window.SafwaIndependentStudentFile=Object.freeze({render});
})();