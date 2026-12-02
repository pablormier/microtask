// Draft store wiring and editor context adapters.
function createDraftCoordinator() {
  return {

    getDraftStore() {
      if (!this.draftStorage) {
        this.draftStorage = createDraftStore({
          initialDrafts: [],
          context: () => ({ workspaceKey: this.workspaceKey, apiToken: this.apiToken,
            available: true }),
          captureFields: draft => this.captureDraftFields(draft),
          onStatus: status => { this.draftWorkspaceStatus = status; },
          onWarning: message => { this.captureComposer.recoveryWarning = message; },
          onSaved: draft => this.clearCaptureStash(draft),
        });
      }
      return this.draftStorage;
    },

    captureContext() {
      if (!this._captureContext) {
        const self = this;
        this._captureContext = {
          get workspaceKey() { return self.workspaceKey; },
          get busy() { return self.busy; },
          get attachmentUploading() { return self.attachmentUploading; },
          get store() { return self.getDraftStore(); },
          get taskDefaults() { return self.taskDefaults; },
          get taskStatuses() { return self.taskStatuses; },
          get taskPriorityPolicy() { return self.taskPriorityPolicy; },
          get taskTypePolicy() { return self.taskTypePolicy; },
          get scopeDefaults() {
            return {
              // A card created under several selected projects or topics has no obvious home.
              project: self.filters.project.length === 1 ? self.filters.project[0] : "",
              topic: self.filters.topic.length === 1 ? self.filters.topic[0] : "",
            };
          },
          getCards: () => self.tasks,
          scheduleDraftSave: (draft, delay) => self.scheduleDraftSave(draft, delay),
          clearStash: draft => self.clearCaptureStash(draft),
          finishWorkspaceDraft: draft => self.finishWorkspaceDraft(draft),
          clearStatus: () => { self.draftWorkspaceStatus = ""; self.captureComposer.message = ""; self.captureComposer.messageError = false; },
          nextTick: callback => self.$nextTick(callback),
          focusInput: () => self.$nextTick(() => {
            const input = (self.$refs && self.$refs.composerBody) || document.getElementById("mt-composer-body");
            if (input) input.focus();
          }),
          confirm: message => typeof window !== "undefined" && typeof window.confirm === "function"
            ? window.confirm(message) : true,
          discardWorkspaceDraft: (draft, confirmed) => self.discardWorkspaceDraft(draft, confirmed),
        };
      }
      return this._captureContext;
    },

    propertyContext() {
      return {
        selected: this.selected,
        busy: this.busy,
        draftBusy: this.draftBusy,
        contentOpen: Boolean(this.contentEditor.open),
        defaults: this.taskDefaults,
        priorityPolicy: this.taskPriorityPolicy,
        typePolicy: this.taskTypePolicy,
        dueKindPolicy: this.taskDueKindPolicy,
        apiPost: (path, body) => this.apiPost(path, body),
        actionMessage: () => this.actionMessage,
        getSelected: () => this.selected,
      };
    },

    contentContext() {
      return {
        workspaceKey: this.workspaceKey,
        selected: this.selected,
        busy: this.busy,
        draftBusy: this.draftBusy,
        attachmentUploading: this.attachmentUploading,
        getSelected: () => this.selected,
        getCards: () => this.tasks,
        saveCardBody: (ref, expectedHash, body) => this.saveCardBody(ref, expectedHash, body),
        // Property saves read a fresh context: the body save has just replaced the selected card.
        hasPropertyChanges: () => this.propertyEditor.changed(),
        canSaveProperties: () => this.propertyEditor.canApply(this.propertyContext(), { allowContentOpen: true }),
        saveProperties: () => this.propertyEditor.apply(this.propertyContext(), { allowContentOpen: true }),
        propertyError: () => this.actionMessage,
        reloadSelected: async () => {
          await this.loadSelectedDetails(true);
          return this.selected;
        },
        confirm: message => typeof window !== "undefined" && typeof window.confirm === "function"
          ? window.confirm(message) : true,
        clearStatus: () => { this.draftWorkspaceStatus = ""; this.captureComposer.message = ""; this.captureComposer.messageError = false; },
        nextTick: callback => this.$nextTick(callback),
        focusInput: () => this.$nextTick(() => this.$refs.detailContentInput?.focus()),
      };
    },

    async saveCardBody(ref, expectedHash, body) {
      this._busyCount = (this._busyCount || 0) + 1;
      this.busy = true;
      this.actionMessage = "";
      this.actionError = false;
      try {
        const query = this.collectionQuery();
        const result = await postJson(
          "/api/card-edit",
          { ref, expected_hash: expectedHash, body, query, include: this.includedCardIds() },
          this.apiToken,
        );
        if (!result.ok) {
          return {
            ok: false,
            conflict: result.conflict,
            error: result.error || "Could not save card content",
          };
        }
        const payload = result.payload;
        await this.saveBodyKeepingProperties(async () => {
          await this.applyPayload(payload, false, query);
          return payload;
        });
        if (!Object.prototype.hasOwnProperty.call(payload, "sync_warning")) {
          this.syncWarning = "";
        }
        this.actionMessage = payload.message || "Content saved";
        this.actionError = false;
        return { ok: true, payload };
      } catch (error) {
        return { ok: false, conflict: false, error: (error && error.message) || "Could not save card content" };
      } finally {
        this._busyCount = Math.max(0, (this._busyCount || 1) - 1);
        this.busy = this._busyCount > 0;
      }
    },

    openSelectedInZen() {
      if (!this.selected || this.busy || this.draftBusy || this.detailLoading || this.detailError || typeof this.selected.body !== "string") return;
      if (this.contentEditor.open) this.contentEditor.toggleZen(this.contentContext(), true);
      else this.contentEditor.beginZen(this.contentContext());
    },

    async loadWorkspaceDrafts() {
      try {
        await this.getDraftStore().load();
      } catch (_) {
        this.draftWorkspaceStatus = "Error";
      }
    },

    visibleDrafts() {
      const query = this.draftSearch.trim().toLowerCase();
      return this.drafts.filter(draft => {
        if (!query) return true;
        return [draft.title, draft.kind, draft.body]
          .some(value => String(value || "").toLowerCase().includes(query));
      }).sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")));
    },

    draftDisplayTitle(draft) {
      if (!draft) return "Untitled draft";
      if (String(draft.title || "").trim()) return String(draft.title).trim();
      // Like the title a saved card gets: images read as their alt text and links as their label.
      const firstLine = String(draft.body || "")
        .replace(/!\[([^\]\r\n]*)\]\([^)\r\n]*\)/g, "$1")
        .replace(/\[([^\]\r\n]+)\]\([^)\r\n]*\)/g, "$1")
        .split(/\r?\n/).find(line => line.trim());
      return firstLine ? firstLine.trim() : "Untitled draft";
    },

    draftExcerpt(draft) {
      const excerpt = String(draft && draft.excerpt || "").trim();
      if (excerpt) return excerpt;
      const text = String(draft && draft.body || "").replace(/\s+/g, " ").trim();
      if (!text) return "Empty draft";
      return text.length > 180 ? text.slice(0, 177).trimEnd() + "…" : text;
    },

    draftSavedLabel(value) {
      if (!value) return "just now";
      const parsed = new Date(String(value).replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/, "$1T$2"));
      return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    },

    async openWorkspaceDraft(draft, event) {
      if (!draft) return;
      if (this.captureComposer.saving) return;
      if (draft.workspaceKey && draft.workspaceKey !== this.workspaceKey) {
        this.captureComposer.message = "This draft belongs to another workspace. Return to that workspace to resume it.";
        this.captureComposer.messageError = true;
        return;
      }
      if (this.captureComposer.draft !== draft) this.captureComposer.persist(this.captureContext());
      this.prepareDraftForEditing(draft);
      this.captureComposer.destroyZenWorkspace();
      this.captureComposer.draft = draft;
      this.captureComposer.recoveryWarning = draft.state === "conflict"
        ? "This draft changed since you opened it. Copy your text or save as a new draft."
        : "";
      this.draftWorkspaceStatus = draft.state === "conflict"
        ? "Error"
        : (draft.state === "dirty" || draft.state === "saving" ? "Saving…" : "Saved in workspace");
      this.captureComposer.openComposer(this.captureContext(), event);
    },

    // A draft loaded from the workspace carries metadata as top-level fields; the composer
    // edits it in taskOptions. Fill in what the composer needs, keeping any existing edits.
    prepareDraftForEditing(draft) {
      // A draft straight from the workspace has no edits yet, so its saved snapshot is
      // taken after normalizing; otherwise opening it would look like an unsaved change.
      const fromWorkspace = !draft.taskOptions && draft.state !== "dirty" && draft.state !== "conflict";
      Object.assign(draft, {
        workspaceKey: this.workspaceKey,
        kind: draft.kind || "note",
        state: draft.state || "clean",
        taskOptions: this.taskOptionsFromDraft(draft),
        created: String(draft.created || ""),
        title: String(draft.title || ""),
        body: String(draft.body || ""),
        instructions: String(draft.instructions || ""),
        content_hash: draft.content_hash || "",
      });
      if (fromWorkspace || !Object.prototype.hasOwnProperty.call(draft, "_saved")) {
        draft._saved = this.getDraftStore().snapshot(draft);
      }
      return draft;
    },

    taskOptionsFromDraft(draft) {
      const nested = draft && (draft.taskOptions || draft.task_options);
      // Editor changes live in taskOptions; top-level fields are server values that go stale.
      const hasNested = Boolean(nested) && typeof nested === "object";
      const saved = hasNested ? nested : draft || {};
      const source = {
        status: saved.status,
        priority: saved.priority,
        type: saved.type,
        project: saved.project,
        topic: saved.topic,
        tags: saved.tags,
        due: saved.due,
        due_kind: saved.due_kind,
      };
      return normalizeMetadataValue(source, {
        task_statuses: this.taskStatuses,
        task_defaults: this.taskDefaults,
      });
    },

    captureDraftFields(draft) {
      if (!draft) return {};
      return {
        ...metadataCoreObject(this.taskOptionsFromDraft(draft)),
        instructions: String(draft.instructions || ""),
      };
    },

    // A capture draft that was not yet saved to the workspace when the signed-in person changed is kept in
    // this browser under the previous person's key, because a server save would file it under the new one.
    // It comes back as a dirty draft when that person's page loads again.
    captureStashKey(workspaceKey) {
      return workspaceKey ? "mt-unsaved-capture:" + workspaceKey : "";
    },

    stashCaptureDraft() {
      const draft = this.captureComposer.draft;
      const key = this.captureStashKey(this.workspaceKey);
      if (!draft || !key || draft.state === "closed") return false;
      const store = this.getDraftStore();
      if (store.isEmpty(draft)) return false;
      const unsaved = draft.state === "dirty" || draft.state === "saving" || draft.state === "conflict" ||
        store.hasChanges(draft);
      if (!unsaved) return false;
      const fields = {
        id: String(draft.id || draft.capture_id || ""),
        capture_id: String(draft.capture_id || draft.id || ""),
        kind: draft.kind || "note",
        title: String(draft.title || ""),
        body: String(draft.body || ""),
        instructions: String(draft.instructions || ""),
        taskOptions: this.taskOptionsFromDraft(draft),
        created: String(draft.created || ""),
        content_hash: String(draft.content_hash || ""),
        origin: String(draft.origin || ""),
      };
      try {
        localStorage.setItem(key, JSON.stringify(fields));
        return true;
      } catch (_) {
        return false;
      }
    },

    // Reopens what stashCaptureDraft kept for this page's key, as a dirty draft that saves itself again.
    restoreCaptureStash() {
      const key = this.captureStashKey(this.workspaceKey);
      if (!key || this.captureComposer.draft) return false;
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(key) || "null");
      } catch (_) {
        saved = null;
      }
      if (!saved || typeof saved !== "object" || !saved.id) {
        try { localStorage.removeItem(key); } catch (_) {}
        return false;
      }
      const store = this.getDraftStore();
      const known = store.drafts.find(item => item.id === saved.id);
      const stashedHash = typeof saved.content_hash === "string" ? saved.content_hash : "";
      const hasKnownConflict = Boolean(known && known.content_hash && stashedHash && known.content_hash !== stashedHash);
      const draft = this.prepareDraftForEditing({
        id: saved.id,
        capture_id: saved.capture_id || saved.id,
        kind: saved.kind === "task" ? "task" : "note",
        title: saved.title,
        body: saved.body,
        instructions: saved.instructions,
        taskOptions: saved.taskOptions && typeof saved.taskOptions === "object" ? saved.taskOptions : {},
        created: saved.created,
        origin: saved.origin || "",
        // Keep the stashed base hash so a concurrent server change triggers conflict detection instead of overwriting.
        content_hash: stashedHash || (known ? known.content_hash : ""),
        _saved: known ? known._saved : null,
        state: hasKnownConflict ? "conflict" : "dirty",
      });
      const stored = store.upsert(draft);
      this.restoredStashId = String(stored.id);
      this.captureComposer.destroyZenWorkspace();
      this.captureComposer.draft = stored;
      this.captureComposer.recoveryWarning = hasKnownConflict
        ? "This draft changed since you opened it. Copy your text or save as a new draft."
        : "Restored the draft you had open when your account changed.";
      this.captureComposer.open = true;
      if (!hasKnownConflict) this.captureComposer.persist(this.captureContext());
      else this.draftWorkspaceStatus = "Error";
      return true;
    },

    // The stash has done its job once the draft is in the workspace again, was discarded, or is empty.
    clearCaptureStash(draft) {
      if (!this.restoredStashId || !draft || String(draft.id) !== this.restoredStashId) return;
      this.restoredStashId = "";
      try { localStorage.removeItem(this.captureStashKey(this.workspaceKey)); } catch (_) {}
    },

    scheduleDraftSave(draft, delay = 450) {
      return this.getDraftStore().schedule(draft, delay);
    },

    async saveConflictAsNewDraft(draft) {
      if (!draft || this.draftBusy) return null;
      const newId = this.captureComposer.makeId();
      const created = this.captureComposer.localIsoSeconds(new Date());
      this.draftBusy = true;
      try {
        const saved = await this.getDraftStore().saveAsNew(draft, newId, created);
        this.prepareDraftForEditing(saved);
        if (this.captureComposer.draft === draft) {
          this.captureComposer.draft = saved;
        }
        this.captureComposer.recoveryWarning = "";
        this.captureComposer.message = "Saved as a new draft";
        this.captureComposer.messageError = false;
        this.draftWorkspaceStatus = "Saved in workspace";
        return saved;
      } catch (error) {
        this.draftWorkspaceStatus = "Error";
        this.captureComposer.recoveryWarning = (error && error.message) || "Could not save as a new draft.";
        return null;
      } finally {
        this.draftBusy = false;
      }
    },

    async finishWorkspaceDraft(draft) {
      if (!draft || draft.state === "conflict" || this.draftBusy) return null;
      this.draftBusy = true;
      try {
        const result = await this.getDraftStore().finish(draft, {
          query: this.collectionQuery(),
          include: this.includedCardIds(),
        });
        if (!result) return null;
        await this.applyPayload(result);
        if (this.captureComposer.draft === draft) {
          this.captureComposer.draft = null;
          this.captureComposer.close(this.captureContext());
        }
        this.draftWorkspaceStatus = "";
        this.captureComposer.recoveryWarning = "";
        this.captureComposer.message = result.saved_ref ? "Created " + result.saved_ref : "Capture created";
        this.captureComposer.messageError = false;
        return result;
      } catch (error) {
        this.draftWorkspaceStatus = "Error";
        this.captureComposer.message = (error && error.message) || "Could not apply draft";
        this.captureComposer.messageError = true;
        return null;
      } finally {
        this.draftBusy = false;
      }
    },

    // Run a body-only save, then rebase pending property edits onto the new
    // content hash, but only when the server preserved their baseline.
    async saveBodyKeepingProperties(save) {
      const baseline = this.propertyEditor.baseline;
      const result = await save();
      if (result && this.selected && this.propertyEditor.comparable(
        this.propertyEditor.values(this.selected, this.taskDefaults)) === baseline) {
        this.propertyEditor.baselineHash = this.selected.content_hash;
        this.propertyEditor.conflict = false;
      }
      return result;
    },

    async discardWorkspaceDraft(draft, confirmed = false) {
      if (!draft || this.draftBusy) return;
      if (typeof window !== "undefined" && typeof window.confirm === "function" &&
          !confirmed && !window.confirm("Discard this draft? This removes it from the workspace.")) return;
      this.draftBusy = true;
      try {
        if (!await this.getDraftStore().discard(draft)) return;
        const discardedId = draft.id;
        if (this.captureComposer.draft && this.captureComposer.draft.id === discardedId) {
          this.captureComposer.destroyZenWorkspace();
          this.captureComposer.draft = null;
          this.captureComposer.zen = false;
          this.captureComposer.previewHtml = "";
          this.captureComposer.message = "";
          this.captureComposer.messageError = false;
          this.captureComposer.recoveryWarning = "";
          this.captureComposer.open = false;
        }
        this.draftWorkspaceStatus = "";
        this.clearCaptureStash({ id: discardedId });
        if (typeof this.notify === "function") this.notify("Draft discarded");
      } catch (error) {
        this.draftWorkspaceStatus = "Error";
        const message = (error && error.message) || "Could not discard draft";
        this.captureComposer.message = message;
        this.captureComposer.messageError = true;
        if (typeof this.notify === "function") this.notify(message, true);
      } finally {
        this.draftBusy = false;
      }
    },

  };
}
