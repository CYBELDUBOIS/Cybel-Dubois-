import React, { useCallback, useEffect, useState } from 'react';
import { Award, BookOpen, CheckCircle2, FileText, PlayCircle, Plus } from 'lucide-react';
import { apiRequest, type CMCUser } from '../../lib/api.ts';
import { ACADEMY_CATEGORIES, formatFCFA } from '../../lib/cmcData.ts';
import { PrintableDocumentModal, type PrintableDocument } from '../ReceiptAndCertPrint.tsx';
import { ShareButton } from '../CMCBrand.tsx';

interface CourseItem {
  id: number;
  code: string;
  title: string;
  category: string;
  instructor_name: string;
  price_fcfa: number;
  duration_hours: number;
  level: string;
  summary: string;
}

interface CourseModule {
  id: number;
  order_index: number;
  title: string;
  video_duration: string;
  lesson_content: string;
  pdf_title: string;
  pdf_summary: string;
  exercise_prompt: string;
  quiz_json: string;
}

interface Enrollment {
  id: number;
  course_id: number;
  course_title: string;
  course_code: string;
  category: string;
  student_name: string;
  payment_status: string;
  progress_pct: number;
  completed_modules_json: string;
  quiz_score: number | null;
  certificate_code: string | null;
  price_fcfa: number;
}

export const AcademyConsole: React.FC<{ user: CMCUser; courses: CourseItem[]; onRefreshPublic: () => void }> = ({
  user,
  courses,
  onRefreshPublic,
}) => {
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [myEnrollments, setMyEnrollments] = useState<Enrollment[]>([]);
  const [allEnrollments, setAllEnrollments] = useState<Enrollment[]>([]);
  const [activeCourse, setActiveCourse] = useState<{ course: CourseItem; modules: CourseModule[] } | null>(null);
  const [activeModuleIdx, setActiveModuleIdx] = useState(0);
  const [quizChoices, setQuizChoices] = useState<Record<number, number>>({});
  const [enrollCourseId, setEnrollCourseId] = useState<number | null>(null);
  const [showCreateCourse, setShowCreateCourse] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintableDocument | null>(null);

  const isTrainerOrAdmin = ['formateur', 'direction'].includes(user.role);
  const canConfirmPayment = ['comptabilite', 'direction'].includes(user.role);

  const loadSpace = useCallback(async () => {
    try {
      const data = await apiRequest<{ enrollments: Enrollment[]; allEnrollments: Enrollment[] }>('/api/academy/my-space');
      setMyEnrollments(data.enrollments);
      setAllEnrollments(data.allEnrollments);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSpace();
  }, [loadSpace]);

  const openCourseReader = async (courseId: number) => {
    setErrMsg(null);
    const data = await apiRequest<{ course: CourseItem; modules: CourseModule[] }>(`/api/academy/courses/${courseId}`);
    setActiveCourse(data);
    setActiveModuleIdx(0);
    setQuizChoices({});
  };

  const handleEnroll = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!enrollCourseId) return;
    setErrMsg(null);
    setFeedback(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ paymentStatus: string }>('/api/academy/enroll', {
        method: 'POST',
        body: JSON.stringify({
          courseId: enrollCourseId,
          paymentMethod: fd.get('paymentMethod'),
          transactionRef: fd.get('transactionRef'),
        }),
      });
      setFeedback(
        res.paymentStatus === 'CONFIRME'
          ? 'Inscription confirmée ! Vous pouvez suivre les modules.'
          : 'Inscription enregistrée. En attente de confirmation comptable de votre paiement.'
      );
      setEnrollCourseId(null);
      await loadSpace();
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : 'Erreur inscription.');
    }
  };

  const handleCompleteModule = async (enrollmentId: number, moduleId: number, questionCount: number) => {
    setErrMsg(null);
    setFeedback(null);
    const answers = Array.from({ length: questionCount }, (_, idx) => quizChoices[idx] ?? -1);
    try {
      const res = await apiRequest<{ progressPct: number; quizScore: number; certificateCode: string | null }>(
        `/api/academy/enrollments/${enrollmentId}/complete-module`,
        {
          method: 'POST',
          body: JSON.stringify({ moduleId, quizAnswers: answers }),
        }
      );
      setFeedback(
        res.certificateCode
          ? `Félicitations ! Parcours complété à 100% (Score ${res.quizScore}%). Attestation délivrée : ${res.certificateCode}`
          : `Module validé (${res.quizScore}% au quiz). Progression globale : ${res.progressPct}%.`
      );
      await loadSpace();
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : 'Erreur validation module.');
    }
  };

  const handleCreateCourse = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrMsg(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ code: string }>('/api/academy/courses', {
        method: 'POST',
        body: JSON.stringify({
          title: fd.get('title'),
          category: fd.get('category'),
          priceFcfa: fd.get('priceFcfa'),
          durationHours: fd.get('durationHours'),
          level: fd.get('level'),
          summary: fd.get('summary'),
          moduleTitle: fd.get('moduleTitle'),
          lessonContent: fd.get('lessonContent'),
          pdfTitle: fd.get('pdfTitle'),
          exercisePrompt: fd.get('exercisePrompt'),
        }),
      });
      setFeedback(`Formation ${res.code} publiée dans l'Académie CMC.`);
      setShowCreateCourse(false);
      onRefreshPublic();
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : 'Erreur création formation.');
    }
  };

  const handleConfirmEnrollment = async (enrId: number) => {
    await apiRequest(`/api/academy/enrollments/${enrId}/confirm`, { method: 'PATCH' });
    setFeedback('Paiement de formation confirmé et comptabilisé.');
    await loadSpace();
  };

  const downloadPdfOutline = (mod: CourseModule) => {
    const content = `CAISSE MUTUELLE CONSEIL (CMC) — SUPPORT PEDAGOGIQUE\n\nDocument : ${mod.pdf_title}\nModule : ${mod.title}\n\nSynthèse :\n${mod.pdf_summary}\n\nContenu :\n${mod.lesson_content}\n\nExercice pratique :\n${mod.exercise_prompt}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = mod.pdf_title.replace('.pdf', '.txt');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2547]">CMC Formation & Académie (E-Learning)</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            5 filières certifiantes · Cours structurés, supports PDF, exercices, quiz et attestations
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ShareButton title="Académie CMC — Formations Professionnelles" page="formation-academie" variant="whatsapp" label="Partager le catalogue" />
          {isTrainerOrAdmin && (
            <button
              type="button"
              onClick={() => setShowCreateCourse(!showCreateCourse)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-3.5 py-2 text-xs font-medium text-white min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Publier une formation</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errMsg && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errMsg}</div>}

      {showCreateCourse && isTrainerOrAdmin && (
        <form onSubmit={handleCreateCourse} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-base font-bold text-[#0F2547]">Tableau de bord Formateur — Publier un cours</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input name="title" required placeholder="Titre de la formation *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
            <select name="category" required className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
              {ACADEMY_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
            <input name="priceFcfa" type="number" required defaultValue="45000" placeholder="Tarif FCFA *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="durationHours" type="number" required defaultValue="16" placeholder="Durée (heures) *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="level" defaultValue="Professionnel" placeholder="Niveau" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <textarea name="summary" required rows={2} placeholder="Objectifs pédagogiques *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input name="moduleTitle" placeholder="Titre Module 1" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input name="pdfTitle" placeholder="Nom du support PDF" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <textarea name="lessonContent" rows={2} placeholder="Contenu détaillé de la leçon 1" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <input name="exercisePrompt" placeholder="Énoncé de l'exercice pratique" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white">Publier</button>
            <button type="button" onClick={() => setShowCreateCourse(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs">Annuler</button>
          </div>
        </form>
      )}

      {/* My Enrollments */}
      {myEnrollments.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0F2547]">Tableau de bord Apprenant — Mes formations ({myEnrollments.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myEnrollments.map((enr) => (
              <div key={enr.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <p className="font-mono-num text-[11px] text-slate-500">{enr.course_code} · Paiement : {enr.payment_status}</p>
                    <p className="font-bold text-sm text-[#0F2547]">{enr.course_title}</p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[#15803D]">{enr.progress_pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-[#15803D]" style={{ width: `${enr.progress_pct}%` }} />
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openCourseReader(enr.course_id)}
                    className="inline-flex items-center gap-1.5 rounded bg-[#0F2547] px-3 py-1.5 text-xs font-medium text-white"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    <span>Ouvrir le cours</span>
                  </button>
                  {enr.certificate_code && (
                    <button
                      type="button"
                      onClick={() =>
                        setPrintDoc({
                          type: 'CERTIFICATE',
                          documentNumber: enr.certificate_code!,
                          title: 'Attestation de Réussite Académie CMC',
                          holderName: enr.student_name,
                          groupOrCourse: `${enr.course_title} (${enr.course_code})`,
                          dateStr: new Date().toISOString().slice(0, 10),
                          statusLabel: `Validé — Score Quiz ${enr.quiz_score ?? 100}%`,
                          extraLine: 'Attestation délivrée conformément aux évaluations pédagogiques de Caisse Mutuelle Conseil (CMC).',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded bg-[#C89B3C] px-3 py-1.5 text-xs font-semibold text-[#0F2547]"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Certificat PDF</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Two-Zone Module Reader */}
      {activeCourse && (
        <div className="rounded-xl border border-[#0F2547] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="font-mono-num text-xs text-slate-500">{activeCourse.course.code}</p>
              <h2 className="text-lg font-bold text-[#0F2547]">{activeCourse.course.title}</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveCourse(null)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
            >
              Fermer le lecteur
            </button>
          </div>

          {activeCourse.modules.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {activeCourse.modules.map((m, i) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setActiveModuleIdx(i);
                        setQuizChoices({});
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                        activeModuleIdx === i ? 'bg-[#0F2547] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      Module {i + 1}
                    </button>
                  ))}
                </div>

                {(() => {
                  const mod = activeCourse.modules[activeModuleIdx];
                  return (
                    <div className="space-y-4">
                      <div className="rounded-lg bg-[#0F2547] text-white p-5 space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#C89B3C]">
                          <span className="inline-flex items-center gap-1.5">
                            <PlayCircle className="w-4 h-4" />
                            <span>Capsule Vidéo Pédagogique</span>
                          </span>
                          <span className="font-mono-num">{mod.video_duration}</span>
                        </div>
                        <h3 className="text-base font-bold">{mod.title}</h3>
                      </div>

                      <div className="text-sm text-slate-700 leading-relaxed">{mod.lesson_content}</div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-[#0F2547]">{mod.pdf_title}</p>
                          <p className="text-xs text-slate-600">{mod.pdf_summary}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadPdfOutline(mod)}
                          className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F2547]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Télécharger support</span>
                        </button>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-4">
                        <p className="text-xs font-bold text-[#0F2547]">Exercice pratique</p>
                        <p className="text-xs text-slate-600 mt-1">{mod.exercise_prompt}</p>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Right Zone: Quiz & Progress Control */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0F2547]">Évaluation & Quiz du module</h3>
                {(() => {
                  const mod = activeCourse.modules[activeModuleIdx];
                  const questions = JSON.parse(mod.quiz_json || '[]') as Array<{ q: string; options: string[] }>;
                  const enrollment = myEnrollments.find((e) => e.course_id === activeCourse.course.id);

                  return (
                    <>
                      <div className="space-y-4">
                        {questions.map((item, qIdx) => (
                          <div key={qIdx} className="space-y-2">
                            <p className="text-xs font-semibold text-slate-900">
                              {qIdx + 1}. {item.q}
                            </p>
                            <div className="space-y-1.5">
                              {item.options.map((opt, oIdx) => (
                                <label
                                  key={oIdx}
                                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs cursor-pointer hover:border-[#0F2547]"
                                >
                                  <input
                                    type="radio"
                                    name={`q-${mod.id}-${qIdx}`}
                                    checked={quizChoices[qIdx] === oIdx}
                                    onChange={() => setQuizChoices({ ...quizChoices, [qIdx]: oIdx })}
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      {enrollment ? (
                        <button
                          type="button"
                          onClick={() => handleCompleteModule(enrollment.id, mod.id, questions.length)}
                          className="w-full rounded-lg bg-[#15803D] py-2.5 text-xs font-medium text-white hover:bg-[#166534] min-h-[42px]"
                        >
                          Valider mes réponses & marquer terminé
                        </button>
                      ) : (
                        <p className="text-xs text-slate-600">
                          Inscrivez-vous à ce cours pour enregistrer votre score et obtenir votre attestation.
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-600">Aucun module publié pour cette formation.</p>
          )}
        </div>
      )}

      {/* Catalog */}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setCatFilter('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${catFilter === 'ALL' ? 'bg-white text-[#0F2547] shadow-sm' : 'text-slate-600'}`}
          >
            Toutes les filières
          </button>
          {ACADEMY_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCatFilter(c.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${catFilter === c.key ? 'bg-white text-[#0F2547] shadow-sm' : 'text-slate-600'}`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses
            .filter((c) => catFilter === 'ALL' || c.category === catFilter)
            .map((c) => {
              const enrolled = myEnrollments.some((e) => e.course_id === c.id);
              return (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono-num">{c.code}</span>
                      <span>{c.duration_hours}h · {c.level}</span>
                    </div>
                    <h3 className="mt-1.5 font-bold text-base text-[#0F2547]">{c.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Formateur : {c.instructor_name}</p>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">{c.summary}</p>
                  </div>
                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                    <span className="font-mono-num font-bold text-sm text-[#15803D]">{formatFCFA(c.price_fcfa)}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openCourseReader(c.id)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-[#0F2547]"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Aperçu</span>
                      </button>
                      {!enrolled && (
                        <button
                          type="button"
                          onClick={() => setEnrollCourseId(c.id)}
                          className="rounded bg-[#0F2547] px-3 py-1.5 text-xs font-medium text-white"
                        >
                          S’inscrire
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          {courses.length === 0 && (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              Aucune formation publiée dans cet environnement pour le moment.
            </div>
          )}
        </div>
      </div>

      {/* Enroll Payment Modal */}
      {enrollCourseId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleEnroll} className="w-full max-w-md rounded-xl bg-white p-6 space-y-4 border border-slate-200 shadow-xl">
            <h3 className="text-lg font-bold text-[#0F2547]">Inscription & Paiement Formation</h3>
            <select name="paymentMethod" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="MTN_MOMO">MTN Mobile Money</option>
              <option value="AIRTEL_MONEY">Airtel Money</option>
              <option value="MANUEL">Paiement caisse CMC</option>
            </select>
            <input
              name="transactionRef"
              required
              placeholder="Référence de transaction *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num uppercase"
            />
            <div className="flex gap-2 pt-2">
              <button type="submit" className="flex-1 rounded-lg bg-[#15803D] py-2.5 text-sm font-medium text-white">
                Valider l’inscription
              </button>
              <button type="button" onClick={() => setEnrollCourseId(null)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm">
                Annuler
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Trainer / Accounting Enrollment Confirmation Table */}
      {(isTrainerOrAdmin || canConfirmPayment) && allEnrollments.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#0F2547]">Suivi pédagogique & règlements apprenants ({allEnrollments.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Apprenant</th>
                  <th className="py-2.5 px-3">Formation</th>
                  <th className="py-2.5 px-3">Progression</th>
                  <th className="py-2.5 px-3">Paiement</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allEnrollments.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#0F2547]">{e.student_name}</td>
                    <td className="py-2.5 px-3">{e.course_title}</td>
                    <td className="py-2.5 px-3 font-mono-num">{e.progress_pct}%</td>
                    <td className="py-2.5 px-3 font-medium">{e.payment_status}</td>
                    <td className="py-2.5 px-4 text-right">
                      {e.payment_status === 'EN_ATTENTE' && canConfirmPayment && (
                        <button
                          type="button"
                          onClick={() => handleConfirmEnrollment(e.id)}
                          className="rounded bg-[#15803D] px-2.5 py-1 text-[11px] font-medium text-white"
                        >
                          Confirmer paiement
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PrintableDocumentModal doc={printDoc} onClose={() => setPrintDoc(null)} />
    </div>
  );
};
