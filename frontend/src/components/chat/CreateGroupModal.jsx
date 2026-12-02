import { useState } from "react";
import { Avatar, Button, Modal, SearchField, useOverlayState } from "@heroui/react";
import { CheckIcon, LoaderIcon, UsersIcon } from "lucide-react";
import { getInitials } from "../../hooks/useSelectedConversation";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import { AvatarWithOnlineIndicator } from "./AvatarWithOnlineIndicator";

export function CreateGroupModal() {
  const modal = useOverlayState();
  const users = useChatStore((state) => state.users);
  const createGroup = useChatStore((state) => state.createGroup);
  const onlineUsers = useAuthStore((state) => state.onlineUsers);

  const [groupName, setGroupName] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const normalizedSearch = memberSearch.trim().toLowerCase();
  const filteredUsers = normalizedSearch
    ? users.filter(
        (u) =>
          u.fullName.toLowerCase().includes(normalizedSearch) ||
          u.email?.toLowerCase().includes(normalizedSearch),
      )
    : users;

  const toggleMember = (userId) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const resetAndClose = () => {
    setGroupName("");
    setMemberSearch("");
    setSelectedIds([]);
    modal.close();
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!groupName.trim() || selectedIds.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const created = await createGroup({
        name: groupName.trim(),
        participantIds: selectedIds,
      });
      if (created) resetAndClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal.Root state={modal}>
      <Modal.Trigger>
        <Button
          variant="ghost"
          size="sm"
          isIconOnly
          aria-label="New group chat"
          title="New group chat"
          className="shrink-0"
        >
          <UsersIcon className="size-4.5" aria-hidden />
        </Button>
      </Modal.Trigger>

      <Modal.Backdrop variant="opaque">
        <Modal.Container size="md" scroll="inside" placement="center">
          <Modal.Dialog className="max-h-[85dvh] border border-border bg-background text-foreground shadow-2xl">
            <Modal.Header className="flex flex-row items-center justify-between gap-3 border-b border-border pb-3">
              <Modal.Heading className="text-lg font-semibold tracking-tight">
                New group chat
              </Modal.Heading>
              <Modal.CloseTrigger onPress={resetAndClose} />
            </Modal.Header>

            <Modal.Body className="pt-4">
              <form id="create-group-form" onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="group-name-input" className="block text-xs font-medium text-muted">
                    Group name
                  </label>
                  <input
                    id="group-name-input"
                    type="text"
                    maxLength={80}
                    placeholder="e.g. Weekend Trip, Design Team"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted focus:border-accent"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">Add members</span>
                    <span className="text-xs font-medium text-accent">
                      {selectedIds.length} selected
                    </span>
                  </div>

                  <SearchField
                    fullWidth
                    variant="secondary"
                    aria-label="Filter people"
                    value={memberSearch}
                    onChange={setMemberSearch}
                  >
                    <SearchField.Group className="rounded-xl">
                      <SearchField.SearchIcon />
                      <SearchField.Input placeholder="Search people..." />
                      {memberSearch ? <SearchField.ClearButton /> : null}
                    </SearchField.Group>
                  </SearchField>

                  <div className="max-h-60 divide-y divide-border overflow-y-auto rounded-xl border border-border">
                    {filteredUsers.length === 0 ? (
                      <p className="px-4 py-6 text-center text-sm text-muted">No people found.</p>
                    ) : (
                      filteredUsers.map((user) => {
                        const isSelected = selectedIds.includes(user._id);
                        return (
                          <button
                            key={user._id}
                            type="button"
                            onClick={() => toggleMember(user._id)}
                            className={`flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors ${
                              isSelected ? "bg-accent-soft" : "hover:bg-surface/80"
                            }`}
                          >
                            <AvatarWithOnlineIndicator isOnline={onlineUsers.includes(user._id)}>
                              <Avatar className="size-9 shrink-0">
                                <Avatar.Image alt={user.fullName} src={user.profilePic} />
                                <Avatar.Fallback className="text-xs font-medium">
                                  {getInitials(user.fullName)}
                                </Avatar.Fallback>
                              </Avatar>
                            </AvatarWithOnlineIndicator>

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">{user.fullName}</p>
                              <p className="truncate text-xs text-muted">{user.email}</p>
                            </div>

                            <span
                              className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                isSelected
                                  ? "border-accent bg-accent text-accent-foreground"
                                  : "border-border bg-background"
                              }`}
                            >
                              {isSelected ? <CheckIcon className="size-3" strokeWidth={3} /> : null}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </form>
            </Modal.Body>

            <Modal.Footer className="flex justify-end gap-2 border-t border-border pt-3">
              <Button variant="ghost" size="sm" onPress={resetAndClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="create-group-form"
                variant="primary"
                size="sm"
                isDisabled={!groupName.trim() || selectedIds.length === 0 || isSubmitting}
              >
                {isSubmitting ? <LoaderIcon className="size-4 animate-spin" /> : null}
                Create group
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  );
}
