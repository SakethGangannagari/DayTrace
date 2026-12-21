import { jsPDF } from 'jspdf';
import { formatShortDate } from './dateUtils';
import { getCategoryMeta, getMoodMeta } from './constants';
import { stripHtml } from './sanitize';

export function exportDataAsJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `daytrace-backup-${dateStamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDiaryAsPdf(entries, user) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Cover Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 120, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text('DayTrace', margin, 56);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(196, 181, 253);
  doc.text('Record Today. Remember Yesterday.', margin, 78);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(10);
  doc.text(
    `Personal Diary Export  •  ${user?.name || 'DayTrace User'}  •  ${entries.length} entries`,
    margin,
    100
  );

  y = 152;
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));

  sorted.forEach((entry, idx) => {
    ensureSpace(120);

    // Date & metadata line
    const cat = getCategoryMeta(entry.category).label;
    const mood = getMoodMeta(entry.mood).label;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(109, 40, 217);
    doc.text(
      `${formatShortDate(entry.date)}  •  ${cat}  •  Mood: ${mood}${entry.isFavorite ? '  •  ★ Favourite' : ''}`,
      margin,
      y
    );
    y += 18;

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(entry.title || 'Untitled Entry', maxWidth);
    doc.text(titleLines, margin, y);
    y += titleLines.length * 18 + 6;

    // Body
    const bodyText = stripHtml(entry.contentHtml || '');
    if (bodyText) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(51, 65, 85);
      const lines = doc.splitTextToSize(bodyText, maxWidth);
      for (const line of lines) {
        ensureSpace(18);
        doc.text(line, margin, y);
        y += 15;
      }
      y += 6;
    }

    // Structured fields
    const sections = [
      ['Work Completed', entry.workCompleted],
      ['Pending Work', entry.pendingWork],
      ['Things Learned Today', entry.learnedToday],
      ['Tomorrow’s Plan', entry.tomorrowPlan],
    ];
    for (const [label, value] of sections) {
      if (!value || !value.trim()) continue;
      ensureSpace(34);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text(`${label}:`, margin, y);
      y += 13;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      const vLines = doc.splitTextToSize(value.trim(), maxWidth);
      for (const vl of vLines) {
        ensureSpace(15);
        doc.text(vl, margin, y);
        y += 14;
      }
      y += 4;
    }

    if (entry.tags?.length) {
      ensureSpace(22);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Tags: ${entry.tags.map((t) => `#${t}`).join('  ')}`, margin, y);
      y += 14;
    }

    if (idx < sorted.length - 1) {
      y += 8;
      ensureSpace(20);
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, pageWidth - margin, y);
      y += 24;
    }
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`daytrace-diary-${dateStamp}.pdf`);
}
