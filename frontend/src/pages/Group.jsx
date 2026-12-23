import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import useGroupScope from "../hooks/useGroupScope";
import { listMealReferences } from "../services/referenceService";
import {
  addGroupMember,
  createGroup,
  saveGroupPreferences,
  searchGroupUsers,
  subscribeGroupMemberProfiles,
} from "../services/groupService";
import { Link } from "../router";
import "../styles/group.css";

export default function Group() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    group,
    preferences,
    requiredTagIds,
    blockedAllergenIds,
    loading,
    preferencesLoading,
    importingMeals,
    error: groupError,
    refresh,
  } = useGroupScope();
  const [references, setReferences] = useState({ tags: [], allergens: [] });
  const [memberProfiles, setMemberProfiles] = useState({});
  const [draftPreference, setDraftPreference] = useState({ tagIds: [], allergenIds: [] });
  const [pageError, setPageError] = useState("");
  const [groupName, setGroupName] = useState("");
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchError, setSearchError] = useState("");
  const [creating, setCreating] = useState(false);
  const [addingUid, setAddingUid] = useState("");
  const [savingPreferences, setSavingPreferences] = useState(false);

  useEffect(() => {
    let active = true;
    listMealReferences()
      .then((result) => { if (active) setReferences(result); })
      .catch((loadError) => {
        console.error("Could not load group dietary options:", loadError);
        if (active) setPageError("Could not load tags or allergens. Check your connection and reopen this page.");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!group?.id) {
      setMemberProfiles({});
      return undefined;
    }
    return subscribeGroupMemberProfiles(
      group.memberUids || [],
      setMemberProfiles,
      (loadError) => {
        console.error("Could not load group member profiles:", loadError);
        setPageError("Could not load group members. Check that the current Firestore rules are published.");
      },
    );
  }, [group?.id, group?.memberUids?.join(",")]);

  const myPreferences = preferences[user?.uid] || { tagIds: [], allergenIds: [] };
  useEffect(() => {
    setDraftPreference({
      tagIds: [...(myPreferences.tagIds || [])],
      allergenIds: [...(myPreferences.allergenIds || [])],
    });
  }, [group?.id, user?.uid, myPreferences.tagIds?.join(","), myPreferences.allergenIds?.join(",")]);

  useEffect(() => {
    const term = search.trim();
    if (!group || term.length < 2) {
      setSearchResults([]);
      setSearchError("");
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      searchGroupUsers(term, user.uid)
        .then((people) => {
          if (active) {
            setSearchResults(people.filter((person) => !(group.memberUids || []).includes(person.uid)));
            setSearchError("");
          }
        })
        .catch((loadError) => {
          console.error("Could not search users:", loadError);
          if (active) setSearchError("Could not search users. Check your connection and Firestore rules.");
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, group?.id, group?.memberUids?.join(","), user?.uid]);

  const tagName = (id) => references.tags.find((item) => item.id === id)?.name || id;
  const allergenName = (id) => references.allergens.find((item) => item.id === id)?.name || id;
  const groupAtCapacity = (group?.memberUids?.length || 0) >= 20;

  const handleCreateGroup = async (event) => {
    event.preventDefault();
    setCreating(true);
    try {
      await createGroup(groupName);
      setGroupName("");
      refresh();
      showToast("Your group is ready. Search for people to add them.", "success");
    } catch (createError) {
      console.error("Could not create group:", createError);
      showToast(createError.message || "Could not create the group.", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleAddMember = async (person) => {
    if (!group || !person.uid || (group.memberUids || []).includes(person.uid)) return;
    setAddingUid(person.uid);
    try {
      const result = await addGroupMember(group.id, person);
      if (result.alreadyMember) {
        showToast(`${person.displayName || person.email || "Member"} is already in this group.`, "info");
      } else if (result.alreadyInvited) {
        showToast(`${person.displayName || person.email || "Member"} already has a pending invitation.`, "info");
      } else {
        setSearch("");
        setSearchResults([]);
        showToast(`Invitation sent to ${person.displayName || person.email || "the selected member"}.`, "success");
      }
    } catch (addError) {
      console.error("Could not add group member:", addError);
      showToast(addError.message || "Could not add this member.", "error");
    } finally {
      setAddingUid("");
    }
  };

  const togglePreference = (key, id) => {
    setDraftPreference((current) => {
      const selected = current[key] || [];
      return {
        ...current,
        [key]: selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id],
      };
    });
  };

  const handleSavePreferences = async () => {
    if (!group || !user) return;
    setSavingPreferences(true);
    try {
      await saveGroupPreferences(group.id, user.uid, draftPreference.tagIds, draftPreference.allergenIds);
      showToast("Your group food preferences were saved.", "success");
    } catch (saveError) {
      console.error("Could not save group preferences:", saveError);
      showToast(saveError.message || "Could not save preferences.", "error");
    } finally {
      setSavingPreferences(false);
    }
  };

  return (
    <main className="container group-page">
      <header className="group-page__header">
        <div>
          <p className="group-page__eyebrow">Plan together</p>
          <h1>My group</h1>
          <p>Your group shares one meal library and one weekly menu. Everyone’s food preferences apply to the shared plan.</p>
        </div>
        {!loading && !group && (
          <form className="group-create" onSubmit={handleCreateGroup}>
            <label htmlFor="group-name">Create a group</label>
            <div className="group-create__row">
              <input id="group-name" maxLength={60} value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="e.g. Family meals" required />
              <button type="submit" className="btn btn--primary" disabled={creating}>{creating ? "Creating…" : "Create"}</button>
            </div>
          </form>
        )}
      </header>

      {groupError && <p className="group-alert" role="alert">{groupError}</p>}
      {pageError && <p className="group-alert" role="alert">{pageError}</p>}
      {loading ? (
        <section className="group-empty card"><p>Loading your group…</p></section>
      ) : !group ? (
        <section className="group-empty card">
          <h2>You’re not in a group yet</h2>
          <p>Create a group above, or ask a group member to add your account. You can only belong to one group.</p>
        </section>
      ) : (
        <>
          <section className="group-panel card">
            <div className="group-panel__heading">
              <div>
                <p className="group-page__eyebrow">Shared with all members</p>
                <h2>{group.name}</h2>
              </div>
              <span className="group-count">{group.memberUids?.length || 0} members</span>
            </div>
            <ul className="group-members">
              {(group.memberUids || []).map((uid) => (
                <li key={uid}>
                  <strong>{memberProfiles[uid]?.displayName || (uid === user?.uid ? user.displayName : "Group member")}</strong>
                  {memberProfiles[uid]?.email && <small>{memberProfiles[uid].email}</small>}
                  {uid === user?.uid && <span>(you)</span>}
                </li>
              ))}
            </ul>
            <div className="group-invite">
              <label htmlFor="group-search">Add someone</label>
              {groupAtCapacity && <p className="group-hint">This group has reached its 20-member limit.</p>}
              <input id="group-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email" autoComplete="off" />
              {searchError && <p className="group-alert" role="alert">{searchError}</p>}
              {search.trim().length > 0 && search.trim().length < 2 && <p className="group-hint">Enter at least 2 characters to search.</p>}
              {searchResults.length > 0 && (
                <ul className="group-search-results">
                  {searchResults.map((person) => (
                    <li key={person.uid}>
                      <span><strong>{person.displayName || "Unnamed user"}</strong><small>{person.email}</small></span>
                      <button type="button" className="btn btn--secondary" onClick={() => handleAddMember(person)} disabled={addingUid !== "" || groupAtCapacity}>
                        {addingUid === person.uid ? "Inviting…" : "Invite"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {search.trim().length >= 2 && !searchError && searchResults.length === 0 && <p className="group-hint">No matching people found.</p>}
            </div>
          </section>

          <section className="group-panel card">
            <div className="group-panel__heading">
              <div>
                <p className="group-page__eyebrow">Your settings</p>
                <h2>Tags and allergens</h2>
              </div>
            </div>
            <p className="group-copy">Set required tags and allergens to avoid. Every meal placed on the shared weekly menu must have all required tags and none of these allergens.</p>
            <div className="group-preferences">
              <fieldset disabled={preferencesLoading}>
                <legend>Required tags</legend>
                {references.tags.length ? references.tags.map((tag) => (
                  <label key={tag.id} className="group-check">
                    <input type="checkbox" checked={draftPreference.tagIds.includes(tag.id)} onChange={() => togglePreference("tagIds", tag.id)} />
                    <span>{tag.name}</span>
                  </label>
                )) : <p className="group-hint">No tags are available yet.</p>}
              </fieldset>
              <fieldset disabled={preferencesLoading}>
                <legend>Allergens to avoid</legend>
                {references.allergens.length ? references.allergens.map((allergen) => (
                  <label key={allergen.id} className="group-check group-check--allergen">
                    <input type="checkbox" checked={draftPreference.allergenIds.includes(allergen.id)} onChange={() => togglePreference("allergenIds", allergen.id)} />
                    <span>{allergen.name}</span>
                  </label>
                )) : <p className="group-hint">No allergens are available yet.</p>}
              </fieldset>
            </div>
            <button type="button" className="btn btn--primary" onClick={handleSavePreferences} disabled={savingPreferences || preferencesLoading}>
              {savingPreferences ? "Saving…" : "Save my preferences"}
            </button>
            <div className="group-policy">
              <strong>Rules applying to the shared weekly menu</strong>
              <p>Required tags: {requiredTagIds.length ? requiredTagIds.map(tagName).join(", ") : "None set"}.</p>
              <p>Allergens to avoid: {blockedAllergenIds.length ? blockedAllergenIds.map(allergenName).join(", ") : "None set"}.</p>
              {importingMeals && <p>Combining members’ meal libraries…</p>}
            </div>
            <Link to="/calendar" className="btn btn--secondary group-calendar-link">Open the shared weekly menu</Link>
          </section>
        </>
      )}
    </main>
  );
}
