import React, { useEffect, useState, useRef, useCallback } from 'react'
import { useUI } from '../hooks/useUI'
import { useNavigate } from 'react-router-dom'

import useNotesStore from '../store/useNotesStore'
import { searchNotesWithFallback } from '../services/search.service'

import Navbar from '../components/ui/Navbar/Navbar'
import { Sidebar } from '../components/ui/Sidebar/Sidebar'
import { NotesGrid } from '../components/notes/NotesGrid/NotesGrid'
import { useMenu } from '../hooks/useMenu'
import Loading from './Loading'

import { useDebounce } from '../hooks/useDebounce'

const Dashboard = () => {
	const navigate = useNavigate();
	const { device, theme } = useUI();
	const [showSide, setShowSide] = useState(device === 'desktop');

	const notes = useNotesStore(state => state.notes)
	const refresh = useNotesStore(state => state.actions.refresh);
	const addNote = useNotesStore(state => state.actions.addNote);

	const [search, setSearch] = useState('');
	const [searchMode, setSearchMode] = useState(null); // 'semantic' | 'lexical' | null
	const [isWarming, setIsWarming] = useState(false);

	const searchId = useRef(0);
	const lastFilterRef = useRef(null);

	const [displayNotes, setDisplayNotes] = useState([])
	const [loading, setLoading] = useState(true)

	const [view, setView] = useState({ id: "all", type: "system" })

	const menuOptions =
		view.id === 'trash'   ? ['restore', 'delete'] :
		view.id === 'archive' ? ['unarchive', 'trash'] :
		                        ['edit', 'archive', 'trash'];

	const currentMenu = useMenu(menuOptions);

	const updateDisplayNotes = useCallback((searched = null) => {
		let copy = Array.isArray(searched) ? [...searched] : [...notes];

		if (view.type === 'system') {
			switch (view.id) {
				case 'all': copy = copy.filter(x => !x.archived && !x.deleted); break;
				case 'archive': copy = copy.filter(x => x.archived && !x.deleted); break;
				case 'trash': copy = copy.filter(x => x.deleted); break;
			}
		} else {
			copy = copy.filter(x => !x.archived && !x.deleted)
			copy = copy.filter(x => x.categoryId === view.id).map(x => ({ ...x, categoryName: null }))
		}

		copy.sort((a, b) => {
			if (a.pinned === b.pinned) return b.created - a.created;
			else return a.pinned ? -1 : 1;
		})

		setDisplayNotes(copy)
		setLoading(false)
	}, [notes, view])

	const runSearch = useCallback(async (searchFilter, reqId) => {
		setLoading(true);
		try {
			const { notes: search_data, mode, warming } = await searchNotesWithFallback({
				...searchFilter,
				cachedNotes: notes,
			});

			if (reqId !== searchId.current) return;

			setSearchMode(mode ?? 'lexical');
			setIsWarming(Boolean(warming));
			updateDisplayNotes(search_data);
		} catch (err) {
			if (reqId !== searchId.current) return;
			console.log(err);
			setSearchMode('lexical');
			setIsWarming(true);
			updateDisplayNotes([]);
		} finally {
			if (reqId === searchId.current) setLoading(false);
		}
	}, [notes, updateDisplayNotes])

	useEffect(() => {
		refresh();
	}, [refresh])

	const debounce = useDebounce(500)

	const displayCountRef = useRef(displayNotes.length);
	displayCountRef.current = displayNotes.length;

	useEffect(() => {
		const currentSearchId = ++searchId.current;
		const c_search = search.trim();

		if (!c_search) {
			lastFilterRef.current = null;
			setSearchMode(null);
			setIsWarming(false);
			updateDisplayNotes();
			return;
		}

		const searchFilter = {
			query: c_search,
			categoryId: view.type === 'system' ? null : view.id,
			scope: ['archive', 'trash'].includes(view.id) ? view.id : null,
		};

		const serialized = JSON.stringify(searchFilter);
		if (serialized === lastFilterRef.current && displayCountRef.current > 0) return;
		lastFilterRef.current = serialized;

		debounce(() => {
			if (currentSearchId !== searchId.current) return;
			runSearch(searchFilter, currentSearchId);
		});
	}, [notes, search, view]);

	const handleClearSearch = () => {
		searchId.current += 1;
		lastFilterRef.current = null;
		setSearch('');
		setSearchMode(null);
		setIsWarming(false);
		updateDisplayNotes();
	};

	const handleRetrySemantic = () => {
		const c_search = search.trim();
		if (!c_search) return;

		const currentSearchId = ++searchId.current;
		const searchFilter = {
			query: c_search,
			categoryId: view.type === 'system' ? null : view.id,
			scope: ['archive', 'trash'].includes(view.id) ? view.id : null,
		};
		runSearch(searchFilter, currentSearchId);
	};

	const handleCreateNote = async () => {
		const id = await addNote();
		navigate(`/notes/${id}/edit`);
	}

	const isDark = theme === 'dark';
	const pageBg = isDark ? '#121214' : '#fbfbfb';
	const textClr = isDark ? '#a1a1aa' : '#71717a';

	return (
		<div style={{ height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', backgroundColor: pageBg, transition: 'background-color 0.2s ease' }}>
			<Navbar
				search={search} setSearch={setSearch}
				setShowSide={setShowSide}
				buttons={[{ name: 'Note', event: handleCreateNote }]}
			/>
			<div style={{ display: 'flex', flexGrow: 1, minHeight: 0 }}>
				<Sidebar
					isOpen={showSide}
					onClose={() => setShowSide(false)}
					active={view}
					setActive={setView}
				/>
				{!loading ? (
					<NotesGrid
						notes={displayNotes}
						menu={currentMenu}
						searchQuery={search}
						searchMode={searchMode}
						isWarming={isWarming}
						onClearSearch={handleClearSearch}
						onRetrySemantic={handleRetrySemantic}
					/>
				) : (
					<div style={{ display: 'flex', flexGrow: 1, alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui, sans-serif', color: textClr }}>
						<Loading />
					</div>
				)}
			</div>
		</div>
	)
}

export default Dashboard