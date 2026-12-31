import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from '../lang';

export interface LeftSidebarShellProps {
  isLeftPanelCompact: boolean;
  isLeftPanelContentVisible: boolean;
  toggleLeftPanelCompact: () => void;
}

/** Collapsible left sidebar frame shared by Editor Mode and Preview Mode. */
export default function EditorLeftSidebarShell({
  isLeftPanelCompact,
  isLeftPanelContentVisible,
  toggleLeftPanelCompact,
  children,
}: LeftSidebarShellProps & { children: ReactNode }) {
  const text = useTranslations();

  return (
    <aside
      className={`${isLeftPanelCompact ? 'w-12 cursor-pointer hover:bg-neutral-800/30' : 'w-64'} h-full shrink-0 border-r border-neutral-800 bg-neutral-900/30 flex flex-col transition-all duration-300 overflow-hidden`}
      onClick={isLeftPanelCompact ? toggleLeftPanelCompact : undefined}
    >
      <div className="border-b border-neutral-800">
        <button
          onClick={(event) => {
            event.stopPropagation();
            toggleLeftPanelCompact();
          }}
          className={`flex w-full items-center gap-2 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white ${isLeftPanelContentVisible ? 'justify-start px-4 py-3 text-xs font-medium' : 'justify-center p-3'}`}
        >
          {isLeftPanelCompact ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {isLeftPanelContentVisible && <span>{text.sidebar.collapseWindow}</span>}
        </button>
      </div>

      {children}
    </aside>
  );
}
