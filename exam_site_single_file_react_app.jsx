import React, { useState, useEffect, useRef } from 'react';

// Single-file React exam app (Tailwind-ready) — Updated to include:
// - Student name & mobile collection before taking exam
// - Exam scheduled start (datetime-local) + duration (minutes)
// - On-start check ensures exam only starts within scheduled window
// - Attempts saved to localStorage (exam_attempts_v1) with student info
// - Export/Import includes attempts
// - Print-friendly result remains

export default function ExamApp() {
  const [mode, setMode] = useState('home'); // home | admin | prereq | take | result | attempts
  const [isAdmin, setIsAdmin] = useState(false);
  const [password, setPassword] = useState('');
  const [exams, setExams] = useState(() => {
    try { const raw = localStorage.getItem('exams_v1'); return raw ? JSON.parse(raw) : []; } catch (e) { return []; }
  });
  const [attempts, setAttempts] = useState(() => {
    try { const raw = localStorage.getItem('exam_attempts_v1'); return raw ? JSON.parse(raw) : []; } catch (e) { return []; }
  });

  const [currentExamId, setCurrentExamId] = useState(null);
  const [studentName, setStudentName] = useState('');
  const [studentMobile, setStudentMobile] = useState('');
  const [responses, setResponses] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const timerRef = useRef(null);
  const [result, setResult] = useState(null);

  useEffect(() => { localStorage.setItem('exams_v1', JSON.stringify(exams)); }, [exams]);
  useEffect(() => { localStorage.setItem('exam_attempts_v1', JSON.stringify(attempts)); }, [attempts]);

  useEffect(() => {
    if (timeLeft <= 0) {
      clearInterval(timerRef.current);
      if (mode === 'take' && currentExamId) {
        handleSubmit();
      }
    }
  }, [timeLeft]);

  // --- Admin login ---
  function handleAdminLogin(e) {
    e.preventDefault();
    if (password === 'admin123') { setIsAdmin(true); setMode('admin'); setPassword(''); }
    else alert('Password ভুল — ডিফল্ট: admin123');
  }

  function createEmptyExam() {
    const newExam = {
      id: Date.now().toString(),
      title: 'নতুন এক্সাম',
      description: '',
      // scheduled_start stored as ISO string or empty
      scheduled_start: '',
      duration_minutes: 10,
      questions: [],
    };
    setExams(prev => [newExam, ...prev]);
    setMode('admin');
  }

  function addQuestion(examId) {
    const qs = { id: Date.now().toString(), text: 'নতুন প্রশ্ন', choices: ['পছন্দ 1', 'পছন্দ 2', 'পছন্দ 3', 'পছন্দ 4'], answerIndex: 0, points: 1 };
    setExams(prev => prev.map(x => x.id === examId ? { ...x, questions: [...x.questions, qs] } : x));
  }

  function updateExamField(examId, field, value) {
    setExams(prev => prev.map(x => x.id === examId ? { ...x, [field]: value } : x));
  }

  function updateQuestion(examId, qId, field, value) {
    setExams(prev => prev.map(ex => {
      if (ex.id !== examId) return ex;
      return { ...ex, questions: ex.questions.map(q => q.id === qId ? { ...q, [field]: value } : q) };
    }));
  }

  function deleteQuestion(examId, qId) {
    setExams(prev => prev.map(ex => ex.id === examId ? { ...ex, questions: ex.questions.filter(q => q.id !== qId) } : ex));
  }

  function deleteExam(examId) {
    if (!confirm('এই এক্সাম মুছে ফেলতে চান?')) return;
    setExams(prev => prev.filter(x => x.id !== examId));
    setMode('home');
  }

  // --- Start flow: show prereq form (name/mobile) ---
  function openPrereq(examId) {
    setCurrentExamId(examId);
    setStudentName('');
    setStudentMobile('');
    setResponses({});
    setResult(null);
    setMode('prereq');
  }

  // check scheduled time before allowing start
  function canStartExam(exam) {
    if (!exam.scheduled_start) return true; // no schedule => allow
    try {
      const start = new Date(exam.scheduled_start);
      const end = new Date(start.getTime() + (Number(exam.duration_minutes || 10) * 60000));
      const now = new Date();
      // allow start if now >= start and now < end
      return now >= start && now < end;
    } catch (e) {
      return true;
    }
  }

  function startExamWithStudent() {
    const exam = exams.find(x => x.id === currentExamId);
    if (!exam) return alert('Exam not found');
    if (!studentName.trim()) return alert('Student নাম দিন');
    if (!studentMobile.trim()) return alert('Mobile সংখ্যা দিন');

    if (!canStartExam(exam)) {
      // show user the scheduled start & end
      if (exam.scheduled_start) {
        const start = new Date(exam.scheduled_start);
        const end = new Date(start.getTime() + (Number(exam.duration_minutes || 10) * 60000));
        return alert(`এই এক্সামটি নির্দিষ্ট সময়ের জন্য নির্ধারিত।
শুরু: ${start.toLocaleString()}
সমাপ্ত: ${end.toLocaleString()}`);
      }
    }

    setTimeLeft((exam.duration_minutes || 10) * 60);
    setResponses({});
    setMode('take');
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setTimeLeft(t => t - 1), 1000);
  }

  function selectChoice(qId, choiceIdx) {
    setResponses(prev => ({ ...prev, [qId]: choiceIdx }));
  }

  function handleSubmit() {
    clearInterval(timerRef.current);
    const exam = exams.find(x => x.id === currentExamId);
    if (!exam) return;
    let total = 0; let score = 0;
    exam.questions.forEach(q => { total += q.points || 1; if (responses[q.id] !== undefined && responses[q.id] === q.answerIndex) score += (q.points || 1); });

    const attempt = {
      attemptId: Date.now().toString(),
      examId: exam.id,
      examTitle: exam.title,
      studentName: studentName.trim(),
      studentMobile: studentMobile.trim(),
      timestamp: new Date().toISOString(),
      responses,
      total,
      score,
    };
    setAttempts(prev => [attempt, ...prev]);

    setResult({ total, score, examTitle: exam.title });
    setMode('result');
  }

  function viewAttempts() { setMode('attempts'); }

  function exportAll() {
    const payload = { exams, attempts };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `exam_data_backup_${Date.now()}.json`; a.click(); URL.revokeObjectURL(url);
  }

  function importAll(file) {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target.result);
        if (data && Array.isArray(data.exams)) {
          setExams(data.exams || []);
          setAttempts(data.attempts || []);
          alert('Import সম্পন্ন');
        } else alert('ফাইল ফরম্যাট সঠিক নয়');
      } catch (err) { alert('Import error: ' + err.message); }
    };
    reader.readAsText(file);
  }

  // ---------- UI ----------
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold">Simple Exam Site (Student Info + Schedule)</h1>
          <div className="space-x-2">
            <button onClick={() => setMode('home')} className="px-3 py-1 rounded shadow-sm">Home</button>
            <button onClick={() => setMode('admin')} className="px-3 py-1 rounded shadow-sm">Admin</button>
          </div>
        </header>

        {mode === 'home' && (
          <div>
            <h2 className="text-xl mb-2">প্রাপ্য এক্সাম</h2>
            <div className="space-y-3">
              {exams.length === 0 && <div className="p-4 bg-white rounded shadow">কোনো এক্সাম নেই — অ্যাডমিন প্যানেলে যান।</div>}
              {exams.map(ex => {
                const startText = ex.scheduled_start ? (new Date(ex.scheduled_start)).toLocaleString() : 'No schedule';
                return (
                  <div key={ex.id} className="p-4 bg-white rounded shadow flex justify-between items-center">
                    <div>
                      <div className="font-medium">{ex.title}</div>
                      <div className="text-sm text-gray-600">{ex.description}</div>
                      <div className="text-xs text-gray-500">সময়: {ex.duration_minutes} মিনিট · প্রশ্ন: {ex.questions.length} · শুরু: {startText}</div>
                    </div>
                    <div className="space-x-2">
                      <button onClick={() => openPrereq(ex.id)} className="px-3 py-1 rounded bg-blue-600 text-white">Take</button>
                      <button onClick={() => { setCurrentExamId(ex.id); setMode('admin'); setIsAdmin(true); }} className="px-3 py-1 rounded border">Edit</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {mode === 'admin' && (
          <div>
            {!isAdmin && (
              <form onSubmit={handleAdminLogin} className="p-4 bg-white rounded shadow space-y-3">
                <div>Admin লগইন (ক্লায়েন্ট সাইড ডেমো): ডিফল্ট পাসওয়ার্ড: <code>admin123</code></div>
                <input className="w-full p-2 border rounded" value={password} onChange={e => setPassword(e.target.value)} placeholder="password" />
                <div className="flex space-x-2">
                  <button type="submit" className="px-3 py-1 rounded bg-green-600 text-white">লগইন</button>
                  <button type="button" onClick={() => setMode('home')} className="px-3 py-1 rounded border">বাতিল</button>
                </div>
              </form>
            )}

            {isAdmin && (
              <div className="p-4 bg-white rounded shadow space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-lg">Admin Panel</h2>
                  <div className="space-x-2">
                    <button onClick={() => { setIsAdmin(false); setMode('home'); }} className="px-3 py-1 rounded border">Logout</button>
                    <button onClick={createEmptyExam} className="px-3 py-1 rounded bg-blue-600 text-white">নতুন এক্সাম</button>
                    <button onClick={viewAttempts} className="px-3 py-1 rounded">Attempts</button>
                    <button onClick={exportAll} className="px-3 py-1 rounded">Export</button>
                    <label className="px-3 py-1 rounded border cursor-pointer">
                      Import
                      <input type="file" accept="application/json" className="hidden" onChange={e => importAll(e.target.files[0])} />
                    </label>
                  </div>
                </div>

                <div className="space-y-4">
                  {exams.map(ex => (
                    <div key={ex.id} className="p-3 border rounded">
                      <div className="flex justify-between">
                        <input className="font-medium w-2/3 p-1 border rounded" value={ex.title} onChange={e => updateExamField(ex.id, 'title', e.target.value)} />
                        <div className="space-x-2">
                          <input type="number" className="w-20 p-1 border rounded" value={ex.duration_minutes} onChange={e => updateExamField(ex.id, 'duration_minutes', Number(e.target.value))} />
                          <button onClick={() => addQuestion(ex.id)} className="px-2 py-1 rounded bg-indigo-600 text-white">প্রশ্ন যোগ</button>
                          <button onClick={() => deleteExam(ex.id)} className="px-2 py-1 rounded border">Delete</button>
                        </div>
                      </div>

                      <div className="mt-2 grid grid-cols-1 gap-2">
                        <textarea className="w-full p-1 border rounded" value={ex.description} onChange={e => updateExamField(ex.id, 'description', e.target.value)} placeholder="বিবরণ" />
                        <label className="block">
                          Scheduled start:
                          <input type="datetime-local" className="w-full p-1 border rounded mt-1" value={ex.scheduled_start ? ex.scheduled_start.slice(0,16) : ''} onChange={e => updateExamField(ex.id, 'scheduled_start', e.target.value ? new Date(e.target.value).toISOString() : '')} />
                        </label>
                      </div>

                      <div className="mt-3 space-y-3">
                        {ex.questions.map(q => (
                          <div key={q.id} className="p-2 border rounded">
                            <div className="flex justify-between items-start">
                              <input className="w-full p-1 border rounded" value={q.text} onChange={e => updateQuestion(ex.id, q.id, 'text', e.target.value)} />
                            </div>
                            <div className="grid grid-cols-2 gap-2 mt-2">
                              {q.choices.map((c, idx) => (
                                <input key={idx} value={c} onChange={e => { const newChoices = [...q.choices]; newChoices[idx] = e.target.value; updateQuestion(ex.id, q.id, 'choices', newChoices); }} className="p-1 border rounded" />
                              ))}
                            </div>
                            <div className="flex items-center mt-2 space-x-2">
                              <label>Answer index (0-3):</label>
                              <input type="number" min={0} max={q.choices.length-1} value={q.answerIndex} onChange={e => updateQuestion(ex.id, q.id, 'answerIndex', Number(e.target.value))} className="w-20 p-1 border rounded" />
                              <label>Points:</label>
                              <input type="number" value={q.points} onChange={e => updateQuestion(ex.id, q.id, 'points', Number(e.target.value))} className="w-20 p-1 border rounded" />
                              <button onClick={() => deleteQuestion(ex.id, q.id)} className="px-2 py-1 rounded border">Del Q</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

              </div>
            )}
          </div>
        )}

        {mode === 'prereq' && currentExamId && (() => {
          const exam = exams.find(x => x.id === currentExamId);
          if (!exam) return <div>Exam not found</div>;
          const startText = exam.scheduled_start ? (new Date(exam.scheduled_start)).toLocaleString() : 'No schedule';
          return (
            <div className="p-4 bg-white rounded shadow max-w-xl">
              <h2 className="text-lg mb-2">Exam: {exam.title}</h2>
              <div className="text-sm text-gray-600 mb-3">শুরু: {startText} · সময়: {exam.duration_minutes} মিনিট</div>
              <div className="space-y-2">
                <input className="w-full p-2 border rounded" placeholder="Student নাম" value={studentName} onChange={e => setStudentName(e.target.value)} />
                <input className="w-full p-2 border rounded" placeholder="Mobile নম্বর" value={studentMobile} onChange={e => setStudentMobile(e.target.value)} />
              </div>
              <div className="mt-4 flex justify-end space-x-2">
                <button onClick={() => setMode('home')} className="px-3 py-1 rounded border">Back</button>
                <button onClick={startExamWithStudent} className="px-3 py-1 rounded bg-blue-600 text-white">Start Exam</button>
              </div>
            </div>
          );
        })()}

        {mode === 'take' && currentExamId && (() => {
          const exam = exams.find(x => x.id === currentExamId);
          if (!exam) return <div>Exam not found</div>;
          return (
            <div className="p-4 bg-white rounded shadow">
              <div className="flex justify-between items-center mb-3">
                <div>
                  <h2 className="text-lg">{exam.title}</h2>
                  <div className="text-sm text-gray-500">{exam.description}</div>
                  <div className="text-xs text-gray-600">Student: {studentName} · {studentMobile}</div>
                </div>
                <div className="text-right">
                  <div>সময় বাকি:</div>
                  <div className="font-mono text-lg">{Math.floor(timeLeft/60).toString().padStart(2,'0')}:{(timeLeft%60).toString().padStart(2,'0')}</div>
                </div>
              </div>

              <div className="space-y-4">
                {exam.questions.map((q, i) => (
                  <div key={q.id} className="p-3 border rounded">
                    <div className="font-medium">{i+1}. {q.text}</div>
                    <div className="mt-2 grid grid-cols-1 gap-2">
                      {q.choices.map((c, idx) => (
                        <label key={idx} className="block p-2 border rounded cursor-pointer">
                          <input type="radio" name={q.id} checked={responses[q.id] === idx} onChange={() => selectChoice(q.id, idx)} /> {' '}
                          {c}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex justify-end space-x-2">
                <button onClick={() => { if (confirm('Submit করবেন?')) handleSubmit(); }} className="px-4 py-2 rounded bg-green-600 text-white">Submit</button>
                <button onClick={() => { clearInterval(timerRef.current); setMode('home'); }} className="px-4 py-2 rounded border">Cancel</button>
              </div>
            </div>
          );
        })()}

        {mode === 'result' && result && (
          <div className="p-4 bg-white rounded shadow">
            <h2 className="text-xl">Result — {result.examTitle}</h2>
            <div className="mt-2">Score: <strong>{result.score}</strong> / {result.total}</div>
            <div className="mt-3 space-x-2">
              <button onClick={() => { setMode('home'); setResult(null); setCurrentExamId(null); }} className="px-3 py-1 rounded border">Back to Home</button>
              <button onClick={() => window.print()} className="px-3 py-1 rounded bg-blue-600 text-white">Print</button>
            </div>
          </div>
        )}

        {mode === 'attempts' && (
          <div className="p-4 bg-white rounded shadow">
            <h2 className="text-lg mb-3">Attempts (latest first)</h2>
            {attempts.length === 0 && <div className="text-sm text-gray-600">কোনো চেষ্টা পাওয়া যায়নি।</div>}
            <div className="space-y-2">
              {attempts.map(a => (
                <div key={a.attemptId} className="p-2 border rounded">
                  <div className="flex justify-between">
                    <div>
                      <div className="font-medium">{a.examTitle}</div>
                      <div className="text-sm text-gray-600">{a.studentName} · {a.studentMobile} · {new Date(a.timestamp).toLocaleString()}</div>
                      <div className="text-xs">Score: {a.score} / {a.total}</div>
                    </div>
                    <div className="space-x-2">
                      <button onClick={() => { navigator.clipboard?.writeText(JSON.stringify(a)); alert('Copied attempt JSON'); }} className="px-2 py-1 rounded border">Copy JSON</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <button onClick={() => setMode('admin')} className="px-3 py-1 rounded border">Back</button>
            </div>
          </div>
        )}

      </div>

      <footer className="max-w-4xl mx-auto mt-8 text-sm text-gray-500">Demo exam site — student info, schedule, attempts saved in localStorage.</footer>
    </div>
  );
}
