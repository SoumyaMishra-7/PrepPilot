import { InterviewSession } from '../../../shared/types';
import './ScoreCard.css';

interface ScoreCardProps {
  session: InterviewSession;
  onRetry: () => void;
}

function ScoreCard({ session, onRetry }: ScoreCardProps) {
  const score = session.score!;
  const problem = session.problem;

  const getScoreColor = (scoreValue: number) => {
    if (scoreValue >= 80) return 'success';
    if (scoreValue >= 60) return 'warning';
    return 'danger';
  };

  const buildMarkdownReport = () => {
    const qa = session.questions.map((q, idx) => {
      const a = session.answers.find((ans) => ans.questionId === q.id);
      return `### Q${idx + 1}\n${q.text}\n\n**Answer**\n${a?.answer || 'No answer'}`;
    }).join('\n\n');

    return `# PrepPilot Session Report\n\n## Problem\n- Title: ${problem.title}\n- Difficulty: ${problem.difficulty}\n- URL: ${problem.url}\n- Mode: ${session.mode}\n- Style: ${session.style}\n\n## Score\n- Overall: ${score.overall}/100\n- Approach: ${score.approach}/10\n- Complexity: ${score.complexity}/10\n- Edge Cases: ${score.edgeCases}/10\n- Optimization: ${score.optimization}/10\n- Communication: ${score.communication}/10\n\n## Feedback\n${score.feedback}\n\n## Top 3 Weaknesses\n${score.topWeaknesses.map((w) => `- ${w}`).join('\n')}\n\n## Next 5 Practice Actions\n${score.nextActions.map((a, i) => `${i + 1}. ${a}`).join('\n')}\n\n## Suggested Tags\n${score.recommendedTags.map((t) => `- ${t}`).join('\n')}\n\n## Full Strengths\n${score.strengths.map((s) => `- ${s}`).join('\n')}\n\n## Full Weaknesses\n${score.weaknesses.map((w) => `- ${w}`).join('\n')}\n\n## Interview Transcript\n${qa}\n`;
  };

  const downloadMarkdown = () => {
    const content = buildMarkdownReport();
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `preppilot-${problem.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const markdown = buildMarkdownReport()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head><title>PrepPilot Report</title></head>
        <body style="font-family: Arial, sans-serif; margin: 24px;">
          <pre style="white-space: pre-wrap; line-height: 1.45;">${markdown}</pre>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  return (
    <div className="score-card">
      <div className="score-header">
        <h2>Interview Completed</h2>
        <div className={`overall-score ${getScoreColor(score.overall)}`}>
          <span className="score-value">{score.overall}/100</span>
        </div>
      </div>

      <div className="problem-info">
        <h3>{problem.title}</h3>
        <p className="difficulty">{problem.difficulty}</p>
        <p className="meta">Mode: {session.mode} | Style: {session.style}</p>
      </div>

      <div className="detailed-scores">
        <h4>Detailed Breakdown</h4>
        <div className="score-grid">
          <div className="score-item">
            <span className="score-label">Approach</span>
            <div className="score-bar"><div className="score-fill" style={{ width: `${score.approach * 10}%` }} /></div>
            <span className="score-number">{score.approach}/10</span>
          </div>
          <div className="score-item">
            <span className="score-label">Complexity</span>
            <div className="score-bar"><div className="score-fill" style={{ width: `${score.complexity * 10}%` }} /></div>
            <span className="score-number">{score.complexity}/10</span>
          </div>
          <div className="score-item">
            <span className="score-label">Edge Cases</span>
            <div className="score-bar"><div className="score-fill" style={{ width: `${score.edgeCases * 10}%` }} /></div>
            <span className="score-number">{score.edgeCases}/10</span>
          </div>
          <div className="score-item">
            <span className="score-label">Optimization</span>
            <div className="score-bar"><div className="score-fill" style={{ width: `${score.optimization * 10}%` }} /></div>
            <span className="score-number">{score.optimization}/10</span>
          </div>
          <div className="score-item">
            <span className="score-label">Communication</span>
            <div className="score-bar"><div className="score-fill" style={{ width: `${score.communication * 10}%` }} /></div>
            <span className="score-number">{score.communication}/10</span>
          </div>
        </div>
      </div>

      <div className="feedback-section">
        <h4>Feedback</h4>
        <p>{score.feedback}</p>
      </div>

      <div className="action-plan">
        <div>
          <h5>Top 3 Weaknesses</h5>
          <ul>{score.topWeaknesses.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
        <div>
          <h5>Next 5 Practice Actions</h5>
          <ol>{score.nextActions.map((a, i) => <li key={i}>{a}</li>)}</ol>
        </div>
        <div>
          <h5>Suggested Tags</h5>
          <div className="tags">{score.recommendedTags.map((t, i) => <span key={i}>{t}</span>)}</div>
        </div>
      </div>

      <div className="strengths-weaknesses">
        <div>
          <h5>Strengths</h5>
          <ul>{score.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </div>
        <div>
          <h5>Areas for Improvement</h5>
          <ul>{score.weaknesses.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      </div>

      <div className="actions">
        <button className="secondary" onClick={downloadMarkdown}>Export Markdown</button>
        <button className="secondary" onClick={exportPdf}>Export PDF</button>
        <button className="primary" onClick={onRetry}>Practice Another Problem</button>
      </div>
    </div>
  );
}

export default ScoreCard;
