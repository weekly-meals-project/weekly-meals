import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  importGroupMeals,
  resolveGroupMembership,
  subscribeGroup,
  subscribeGroupPreferences,
} from "../services/groupService";

export default function useGroupScope() {
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [preferences, setPreferences] = useState({});
  const [loading, setLoading] = useState(true);
  const [preferencesLoading, setPreferencesLoading] = useState(false);
  const [importingMeals, setImportingMeals] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    setGroup(null);
    setPreferences({});
    setLoading(true);
    setError("");
    if (!user) {
      setLoading(false);
      return undefined;
    }

    resolveGroupMembership()
      .then(({ group: initialGroup }) => {
        if (!active) return;
        if (!initialGroup?.id) {
          setLoading(false);
          return;
        }
        unsubscribe = subscribeGroup(initialGroup.id, (nextGroup) => {
          if (!active) return;
          setGroup(nextGroup);
          setLoading(false);
          if (!nextGroup) setError("Your group is no longer available.");
        }, (loadError) => {
          console.error("Could not load group membership:", loadError);
          if (active) {
            setError("Could not load your group. Check your connection and Firestore rules.");
            setLoading(false);
          }
        });
      })
      .catch((loadError) => {
        console.error("Could not resolve group membership:", loadError);
        if (active) {
          setError(loadError.message || "Could not load your group membership.");
          setLoading(false);
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.uid, refreshKey]);

  const memberKey = (group?.memberUids || []).join(",");
  useEffect(() => {
    if (!group?.id) {
      setPreferences({});
      setPreferencesLoading(false);
      return undefined;
    }
    setPreferencesLoading(true);
    return subscribeGroupPreferences(group.id, group.memberUids || [], (nextPreferences) => {
      setPreferences(nextPreferences);
      setPreferencesLoading(false);
    }, (loadError) => {
      console.error("Could not load group food preferences:", loadError);
      setError("Could not load group food preferences. Check your connection and Firestore rules.");
      setPreferencesLoading(false);
    });
  }, [group?.id, memberKey]);

  useEffect(() => {
    if (!group?.id) {
      setImportingMeals(false);
      return undefined;
    }
    let active = true;
    setImportingMeals(true);
    importGroupMeals(group.id)
      .catch((loadError) => {
        console.error("Could not combine group members’ meals:", loadError);
        if (active) setError(loadError.message || "Could not load the group’s combined meal library.");
      })
      .finally(() => {
        if (active) setImportingMeals(false);
      });
    return () => { active = false; };
  }, [group?.id, memberKey]);

  const requiredTagIds = useMemo(() => [...new Set(
    (group?.memberUids || []).flatMap((uid) => preferences[uid]?.tagIds || []),
  )], [group?.memberUids, preferences]);
  const blockedAllergenIds = useMemo(() => [...new Set(
    (group?.memberUids || []).flatMap((uid) => preferences[uid]?.allergenIds || []),
  )], [group?.memberUids, preferences]);

  return {
    group,
    preferences,
    requiredTagIds,
    blockedAllergenIds,
    loading,
    preferencesLoading,
    importingMeals,
    error,
    setError,
    refresh: () => setRefreshKey((key) => key + 1),
  };
}
