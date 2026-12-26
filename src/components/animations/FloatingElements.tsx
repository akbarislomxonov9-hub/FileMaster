import { motion } from 'framer-motion';
import {
  FileArchive,
  FileCode2,
  FileImage,
  FileText,
  FileType2,
} from 'lucide-react';
import { useAppReducedMotion } from '../../hooks/useReducedMotion';

const FORMAT_CARDS = [
  { ext: 'PDF', label: 'Document', icon: FileText, color: 'text-[#FF647C]', pos: 'left-4 top-6', delay: 0 },
  { ext: 'JPG', label: 'Image', icon: FileImage, color: 'text-[#35C8FF]', pos: 'right-4 top-4', delay: 0.8 },
  { ext: 'PNG', label: 'Graphic', icon: FileImage, color: 'text-[#30D69A]', pos: 'left-8 bottom-8', delay: 1.4 },
  { ext: 'DOCX', label: 'Text', icon: FileType2, color: 'text-[#7965FF]', pos: 'right-8 bottom-12', delay: 0.4 },
  { ext: 'SVG', label: 'Vector', icon: FileCode2, color: 'text-[#FFB84D]', pos: 'left-1/2 -translate-x-1/2 -bottom-2', delay: 1.1 },
];

export function FloatingElements() {
  const reduced = useAppReducedMotion();

  return (
    <div className="pointer-events-none select-none hidden lg:block">
      {FORMAT_CARDS.map((item, idx) => {
        const Icon = item.icon;
        return (
          <motion.div
            key={item.ext}
            initial={{ opacity: 0, y: 12 }}
            animate={
              reduced
                ? { opacity: 1, y: 0 }
                : {
                    opacity: 1,
                    y: [0, idx % 2 === 0 ? -8 : 8, 0],
                  }
            }
            transition={
              reduced
                ? { duration: 0.3 }
                : {
                    opacity: { duration: 0.5, delay: 0.15 * idx },
                    y: {
                      duration: 4.8 + idx * 0.4,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: item.delay,
                    },
                  }
            }
            className={`absolute ${item.pos} z-10 flex items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 bg-[var(--bg-card)]/90 backdrop-blur-md border border-[var(--border-subtle)] shadow-lg`}
          >
            <Icon className={`h-4.5 w-4.5 ${item.color}`} />
            <div className="leading-tight">
              <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                .{item.ext}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {item.label}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

export function CompactFormatStrip() {
  const icons = [
    { ext: 'PDF', icon: FileText, color: 'text-[#FF647C]' },
    { ext: 'JPG', icon: FileImage, color: 'text-[#35C8FF]' },
    { ext: 'PNG', icon: FileImage, color: 'text-[#30D69A]' },
    { ext: 'DOCX', icon: FileType2, color: 'text-[#7965FF]' },
    { ext: 'SVG', icon: FileCode2, color: 'text-[#FFB84D]' },
    { ext: 'ZIP', icon: FileArchive, color: 'text-[#9AA5BA]' },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 lg:hidden">
      {icons.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.ext}
            className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono-tabular text-[var(--text-primary)]"
          >
            <Icon className={`h-3.5 w-3.5 ${item.color}`} />
            <span>{item.ext}</span>
          </div>
        );
      })}
    </div>
  );
}
