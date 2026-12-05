import { useParams } from 'react-router-dom';

export function ResultPage() {
  const { sessionId } = useParams();

  return (
    <section className="space-y-2">
      <h1 className="text-xl font-bold">Results</h1>
      <p className="text-sm text-slate-600">
        {sessionId
          ? `Session summary for ${sessionId} will appear here.`
          : 'Select a completed practice session to review your score and answers.'}
      </p>
    </section>
  );
}
