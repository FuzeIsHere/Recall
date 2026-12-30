import {
    doc,
    addDoc,
    getDoc,
    getDocs,
    writeBatch,
    updateDoc,
    deleteDoc,
    query,
    where,
    collection,
    serverTimestamp
} from "firebase/firestore";

import { auth, db } from "../config/firebase";

const x = collection(db, 'notes')

export async function createNote(note = {}) {
    const data = {
        ownerId: auth.currentUser.uid,
        collaborators: [],

        title: note.title ?? "New",
        content: note.content ?? {
            type: "doc",
            content: [
                {
                    type: "paragraph"
                }
            ]
        },

        preview: note.preview ?? "",
        categoryName: note.categoryName ?? "General",
        categoryId: note.categoryId ?? "x",

        pinned: false,
        archived: false,
        deleted: false,

        created: serverTimestamp(),
        updated: serverTimestamp(),
        textLastUpdated: serverTimestamp(),
    };

    // Generate document references
    const noteDocRef = doc(x);
    const noteEmbeddingDocRef = doc(db, "noteEmbeddings", noteDocRef.id);

    // Create both documents atomically
    const batch = writeBatch(db);

    batch.set(noteDocRef, data);

    batch.set(noteEmbeddingDocRef, {
        ownerId: data.ownerId,
        categoryId: data.categoryId,
        archived: false,
        deleted: false,
        textLastUpdated: data.textLastUpdated,
    });

    await batch.commit();

    return { id: noteDocRef.id, data };
}

export async function getNotes() {
    const q = query(x, where('ownerId', "==", auth.currentUser.uid))
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function getCategoryNotes(categoryId) {
    const q = query(x, where('ownerId', "==", auth.currentUser.uid), where('categoryId', "==", categoryId))
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function getNote(id) {
    try {
        const noteDocRef = doc(db, 'notes', id)
        const docSnap = await getDoc(noteDocRef)

        if (docSnap.exists()) return { id: docSnap.id, ...docSnap.data() };
        else throw 'no such note exists'
    } catch (error) {
        throw error;
    }
}

export async function updateNote(id, updates) {

    delete updates.ownerId;
    delete updates.noteId;
    const noteDocRef = doc(db, 'notes', id);
    await updateDoc(noteDocRef, {
        ...updates,
        ...(('content' in updates) && { textLastUpdated: serverTimestamp() }),
        updated: serverTimestamp(),
    })
}

export async function updateTitle(id, title) {
    if (!title) return;
    const noteDocRef = doc(db, 'notes', id);
    await updateDoc(noteDocRef, {
        title,
        textLastUpdated: serverTimestamp()
    })
    return title
}

export async function updateCategory(id, newCategory) {

    const { name: categoryName, id: categoryId } = newCategory;

    //notes
    const noteDocRef = doc(db, 'notes', id);
    await updateDoc(noteDocRef, {
        categoryName,
        categoryId
    })

    //noteEmbeddings
    const noteEmbeddingDocRef = doc(db, 'noteEmbeddings', id)
    await updateDoc(noteEmbeddingDocRef, {
        categoryId
    })

    return newCategory
}

export async function togglePin(id, curr) {

    //notes
    const noteDocRef = doc(db, 'notes', id);
    await updateDoc(noteDocRef, {
        pinned: !curr
    })

    return !curr
}


export async function toggleArchive(id, curr) {

    //notes
    const noteDocRef = doc(db, 'notes', id);
    await updateDoc(noteDocRef, {
        archived: !curr
    })

    //noteEmbeddings
    const noteEmbeddingDocRef = doc(db, 'noteEmbeddings', id);
    await updateDoc(noteEmbeddingDocRef, {
        archived: !curr
    })

    return !curr
}

export async function toggleTrash(id, curr) {

    //notes
    const noteDocRef = doc(db, 'notes', id);
    await updateDoc(noteDocRef, {
        deleted: !curr
    })

    //noteEmbeddings
    const noteEmbeddingDocRef = doc(db, 'noteEmbeddings', id);
    await updateDoc(noteEmbeddingDocRef, {
        deleted: !curr
    })

    return !curr
}

export async function deleteNote(id) {
    const noteEmbeddingDocRef = doc(db, 'noteEmbeddings', id);
    const noteDocRef = doc(db, 'notes', id);

    try {
        //console.log("Deleting embedding...");
        await deleteDoc(noteEmbeddingDocRef);
        //console.log("Embedding deleted");

        //console.log("Deleting note...");
        await deleteDoc(noteDocRef);
        //console.log("Note deleted");

    } catch (error) {
        console.error("Delete failed:", error);
    }
}
