import React, { useState } from 'react';
import { useUI } from '../../../hooks/useUI';
import { NoteCard } from '../NoteCard/NoteCard';
import { Dropdown } from '../../ui/Dropdown/Dropdown';
import styles from './NotesGrid.module.css';

export const NotesGrid = ({
  notes = [],
  menu,
  searchQuery = '',
  searchMode = null, // 'semantic' | 'lexical' | null
  isWarming = false,
  onClearSearch,
  onRetrySemantic,
}) => {
  const { device, theme } = useUI();
  const [popupTarget, setPopupTarget] = useState(null);
  const [activeNoteId, setActiveNoteId] = useState(null);

  const wrapperClassName = `${styles.wrapper} ${styles[device]} ${styles[theme]}`;
  const gridClassName = `${styles.gridContainer} ${styles[device]}`;

  const handleMenuClick = (e, id) => {
    setActiveNoteId(id);
    setPopupTarget(e.currentTarget.getBoundingClientRect());
  };
  const menuOptions = menu(activeNoteId);

  const trimmedQuery = searchQuery.trim();
  const isSearchActive = Boolean(trimmedQuery);
  const countLabel = `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`;

  return (
    <div className={wrapperClassName}>
      <div className={styles.metaBar}>
        <div className={styles.metaLeft}>
          <span className={styles.countText}>
            {isSearchActive
              ? `${countLabel} matching "${trimmedQuery}"`
              : countLabel}
          </span>

          {isSearchActive && searchMode && (
            <span
              className={`${styles.badge} ${
                searchMode === 'semantic' ? styles.badgeSemantic : styles.badgeLexical
              }`}
              title={
                searchMode === 'semantic'
                  ? 'Ranked by vector embeddings'
                  : 'Instant keyword fallback while vector worker is cold'
              }
            >
              {searchMode === 'semantic' ? 'Semantic' : 'Keyword fallback'}
            </span>
          )}

          {isWarming && (
            <span className={styles.warmingText}>
              Warming semantic search (~30–60s)
            </span>
          )}
        </div>

        <div className={styles.metaActions}>
          {isSearchActive && searchMode === 'lexical' && onRetrySemantic && (
            <button
              type="button"
              className={styles.actionBtn}
              onClick={onRetrySemantic}
            >
              Retry semantic
            </button>
          )}
          {isSearchActive && onClearSearch && (
            <button
              type="button"
              className={styles.actionBtn}
              onClick={onClearSearch}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {notes.length === 0 ? (
        <div className={styles.emptyStateContainer}>
          <p className={styles.emptyStateText}>
            {isSearchActive
              ? `No notes found for "${trimmedQuery}".`
              : 'No notes found. Create a new one to get started!'}
          </p>
        </div>
      ) : (
        <div className={gridClassName}>
          {notes.map((note) => (
            <NoteCard
              key={note.id}
              id={note.id}
              title={note.title}
              preview={note.preview}
              category={note.categoryName}
              updated={note.updated}
              pinned={note.pinned}
              onMenuClick={handleMenuClick}
              isMenuOpen={activeNoteId === note.id}
            />
          ))}
        </div>
      )}

      {popupTarget && (
        <Dropdown
          options={menuOptions}
          triggerRect={popupTarget}
          triggerCorner="bottom-right"
          popupCorner="top-right"
          onClose={() => {
            setPopupTarget(null);
            setActiveNoteId(null);
          }}
        />
      )}
    </div>
  );
};