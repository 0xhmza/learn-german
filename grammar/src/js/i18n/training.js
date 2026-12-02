import { getLang } from './index.js';

const terms = {
  de: {
    gym: 'Verben-Gym', gymIntro: 'Verstehe das Verb, bilde seine Zeiten und setze es in einen Satz.',
    verbs: n => `${n} Verben`, gymStart: 'Runde starten', gymSetup: 'Training einstellen', newRound: 'Neue Runde',
    gymResume: 'Runde fortsetzen', gymEnd: 'Zur Auswertung', difficulty: 'Schwierigkeit',
    starter: 'Einstieg', standard: 'Training', expert: 'Profi',
    difficultyHelp: 'Einstieg übt mit weniger Personen. Training nutzt alle Personen. Profi trainiert den Verbsatz auch im Nebensatz.',
    tasks: 'Aufgaben', tenses: 'Zeiten', length: 'Verben pro Runde', choose: 'Wähle mindestens eine Aufgabe und bei Bedarf eine Zeit.',
    meaning: 'Bedeutung', forms: 'Konjugation', apply: 'Satztraining',
    meaningPrompt: 'Was bedeutet dieses Verb?', formsPrompt: 'Bilde die Verbform für die angegebene Person und Zeit.',
    applyPrompt: 'Ergänze die Verbform in den Lücken.', answerField: 'Antwort', blankField: n => `Lücke ${n}`,
    praesens: 'Präsens', perfekt: 'Perfekt', praeteritum: 'Präteritum', plusquamperfekt: 'Plusquamperfekt',
    futur1: 'Futur I', futur2: 'Futur II', combo: 'Serie', best: 'Beste Serie',
    score: 'Richtig', roundDone: 'Runde geschafft', source: 'Originalübung öffnen',
    compoundTip: 'Achte auf das Hilfsverb und den zweiten Teil der Verbform.',
    prefixTip: 'Achte auf die Position der trennbaren Vorsilbe.',
    endTip: 'Im Nebensatz steht die finite Form am Ende.',
    mistakes: 'Fehler', mistakesIntro: 'Sieh, welche Themen dir Schwierigkeiten machen, und übe deine Fehler gezielt.',
    misses: 'Fehlversuche', pending: 'Offen', fixed: 'Gefestigt', all: 'Alle',
    noMistakes: 'Hier erscheinen Fehler aus deinen Übungen, sobald du eine Antwort überprüfst.',
    noFiltered: 'Für diese Auswahl gibt es keine Einträge.',
    topics: 'Häufigste Fehlerthemen', history: 'Fehlerverlauf', review: 'Gezielt üben',
    openFilter: 'Status', levelFilter: 'Niveau', allTopics: 'Alle Themen',
    reviewRule: 'Zwei richtige Antworten in Folge schließen einen Fehlereintrag ab.',
    reviewed: 'Wiederholung abgeschlossen', reviewedN: (right, total) => `${right} von ${total} richtig`,
    resumeReview: 'Wiederholung fortsetzen', promptFallback: 'Vergleiche deine Antwort mit der Lösung.',
    reference: 'Text zur Aufgabe',
    listenAgain: 'Anhören', noAudio: 'Audio ist auf diesem Gerät gerade nicht verfügbar.',
    missing: 'Keine Antwort', sourceOnly: 'Wiederhole diese Aufgabe in der Originalübung.',
    gymSource: 'Verben-Gym', grammarSource: 'Grammatik', cardsSource: 'Karteikarten',
    writingSource: 'Schreiben', sprachSource: 'Sprachbausteine', examSource: 'Modelltests',
    listeningSource: 'Hören', readingSource: 'Lesen'
  },
  ar: {
    gym: 'صالة تدريب الأفعال', gymIntro: 'افهم معنى الفعل، وصرّفه في أزمنة مختلفة، ثم استخدمه في جملة.',
    verbs: n => `${n} فعلًا`, gymStart: 'ابدأ الجولة', gymSetup: 'إعداد التدريب', newRound: 'جولة جديدة',
    gymResume: 'تابع الجولة', gymEnd: 'عرض النتيجة', difficulty: 'الصعوبة',
    starter: 'تمهيدي', standard: 'تدريب', expert: 'متقدم',
    difficultyHelp: 'التمهيدي يستخدم ضمائر أقل. التدريب يستخدم كل الضمائر. المتقدم يتدرّب أيضًا على ترتيب الفعل في الجملة التابعة.',
    tasks: 'المهام', tenses: 'الأزمنة', length: 'الأفعال في الجولة', choose: 'اختر مهمة واحدة على الأقل وزمنًا عند الحاجة.',
    meaning: 'المعنى', forms: 'التصريف', apply: 'تطبيق في جملة',
    meaningPrompt: 'ما معنى هذا الفعل؟', formsPrompt: 'صرّف الفعل حسب الضمير والزمن المحددين.',
    applyPrompt: 'أكمل صيغة الفعل في الفراغات.', answerField: 'الإجابة', blankField: n => `الفراغ ${n}`,
    praesens: 'الحاضر', perfekt: 'الماضي المركّب', praeteritum: 'الماضي البسيط', plusquamperfekt: 'الماضي الأسبق',
    futur1: 'المستقبل الأول', futur2: 'المستقبل التام', combo: 'السلسلة', best: 'أفضل سلسلة',
    score: 'صحيح', roundDone: 'أكملت الجولة', source: 'افتح التمرين الأصلي',
    compoundTip: 'انتبه إلى الفعل المساعد والجزء الثاني من الصيغة.',
    prefixTip: 'انتبه إلى موضع البادئة القابلة للفصل.',
    endTip: 'في الجملة التابعة يأتي الفعل المصرف في النهاية.',
    mistakes: 'الأخطاء', mistakesIntro: 'تعرّف على أكثر المواضيع التي تخطئ فيها وتدرّب عليها.',
    misses: 'محاولات خاطئة', pending: 'تحتاج مراجعة', fixed: 'تمت معالجتها', all: 'الكل',
    noMistakes: 'ستظهر هنا أخطاء تمارينك بعد التحقق من إجاباتك.',
    noFiltered: 'لا توجد أخطاء ضمن هذا الاختيار.',
    topics: 'المواضيع الأكثر تكرارًا', history: 'سجل الأخطاء', review: 'تدرّب على الأخطاء',
    openFilter: 'الحالة', levelFilter: 'المستوى', allTopics: 'جميع المواضيع',
    reviewRule: 'إجابتان صحيحتان متتاليتان تنهيان مراجعة الخطأ.',
    reviewed: 'اكتملت المراجعة', reviewedN: (right, total) => `${right} من ${total} صحيح`,
    resumeReview: 'تابع المراجعة', promptFallback: 'قارن إجابتك بالحل.',
    reference: 'نص السؤال',
    listenAgain: 'استمع', noAudio: 'الصوت غير متاح حاليًا على هذا الجهاز.',
    missing: 'بدون إجابة', sourceOnly: 'أعد المحاولة في التمرين الأصلي.',
    gymSource: 'تدريب الأفعال', grammarSource: 'القواعد', cardsSource: 'البطاقات',
    writingSource: 'الكتابة', sprachSource: 'عناصر اللغة', examSource: 'نماذج الامتحان',
    listeningSource: 'الاستماع', readingSource: 'القراءة'
  }
};

export function trainingLabel(key, ...args) {
  const value = terms[getLang()][key];
  return typeof value === 'function' ? value(...args) : value;
}

export const trainingText = key => ({ de: terms.de[key], ar: terms.ar[key] });
