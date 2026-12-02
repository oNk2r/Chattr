import { useState } from "react";
import { Avatar, Button, Modal, useOverlayState } from "@heroui/react";
import { InfoIcon, LogOutIcon, PlusIcon, ShieldIcon, UserMinusIcon } from "lucide-react";
import { getInitials } from "../../hooks/useSelectedConversation";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import { AvatarWithOnlineIndicator } from "./AvatarWithOnlineIndicator";

export function GroupInfoModal({ conversation }) {
  const modal = useOverlayState();
  const authUser = useAuthStore((state) => state.authUser);
  const onlineUsers = useAuthStore((state) => state.onlineUsers);
  const users = useChatStore((state) => state.users);
  const updateGroup = useChatStore((state) => state.updateGroup);
  const leaveGroup = useChatStore((state) => state.leaveGroup);

  const [nameInput, setNameInput] = useState(conversation.peer.name);
  const [isUpdating, setIsUpdating] = useState(false);

  const isAdmin = conversation.admins?.some((id) => String(id) === String(authUser?._id));
  const participantIds = new Set(conversation.participants.map((p) => String(p._id)));
  const addableUsers = users.filter((u) => !participantIds.has(String(u._id)));

  const handleRename = async (e) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed === conversation.peer.name || isUpdating) return;
    setIsUpdating(true);
    try {
      await updateGroup(conversation.id, { name: trimmed });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAddMember = async (userId) => {
    setIsUpdating(true);
    try {
      await updateGroup(conversation.id, { addParticipantIds: [userId] });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRemoveMember = async (userId) => {
    setIsUpdating(true);
    try {
      await updateGroup(conversation.id, { removeParticipantId: userId });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleLeave = async () => {
    setIsUpdating(true);
    try {
      const ok = await leaveGroup(conversation.id);
      if (ok) modal.close();
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <Modal.Root state={modal}>
      <Modal.Trigger>
        <Button
          variant="ghost"
          size="sm"
          isIconOnly
          aria-label="Group info"
          title="Group info"
          className="shrink-0"
          onPress={() => setNameInput(conversation.peer.name)}
        >
          <InfoIcon className="size-5" aria-hidden />
        </Button>
      </Modal.Trigger>

      <Modal.Backdrop variant="opaque">
        <Modal.Container size="md" scroll="inside" placement="center">
          <Modal.Dialog className="max-h-[85dvh] border border-border bg-background text-foreground shadow-2xl">
            <Modal.Header className="flex flex-row items-center justify-between gap-3 border-b border-border pb-3">
              <Modal.Heading className="text-lg font-semibold tracking-tight">
                Group details
              </Modal.Heading>
              <Modal.CloseTrigger />
            </Modal.Header>

            <Modal.Body className="space-y-5 pt-4">
              {isAdmin ? (
                <form onSubmit={handleRename} className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <label htmlFor="edit-group-name" className="block text-xs font-medium text-muted">
                      Group name
                    </label>
                    <input
                      id="edit-group-name"
                      type="text"
                      maxLength={80}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    isDisabled={
                      !nameInput.trim() || nameInput.trim() === conversation.peer.name || isUpdating
                    }
                  >
                    Save
                  </Button>
                </form>
              ) : (
                <div>
                  <p className="text-xs font-medium text-muted">Group name</p>
                  <p className="mt-0.5 text-base font-semibold">{conversation.peer.name}</p>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted">
                  Members ({conversation.participants.length})
                </p>
                <div className="divide-y divide-border rounded-xl border border-border">
                  {conversation.participants.map((member) => {
                    const isSelf = String(member._id) === String(authUser?._id);
                    const memberIsAdmin = conversation.admins?.some(
                      (id) => String(id) === String(member._id),
                    );
                    return (
                      <div key={member._id} className="flex items-center gap-3 px-3 py-2">
                        <AvatarWithOnlineIndicator
                          isOnline={isSelf || onlineUsers.includes(member._id)}
                        >
                          <Avatar className="size-9 shrink-0">
                            <Avatar.Image alt={member.fullName} src={member.profilePic} />
                            <Avatar.Fallback className="text-xs font-medium">
                              {getInitials(member.fullName)}
                            </Avatar.Fallback>
                          </Avatar>
                        </AvatarWithOnlineIndicator>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-medium">
                              {member.fullName}
                              {isSelf ? " (You)" : ""}
                            </p>
                            {memberIsAdmin ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                                <ShieldIcon className="size-2.5" aria-hidden />
                                Admin
                              </span>
                            ) : null}
                          </div>
                          <p className="truncate text-xs text-muted">{member.email}</p>
                        </div>

                        {isAdmin && !isSelf ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            isIconOnly
                            aria-label={`Remove ${member.fullName}`}
                            title={`Remove ${member.fullName}`}
                            isDisabled={isUpdating}
                            className="text-danger"
                            onPress={() => handleRemoveMember(member._id)}
                          >
                            <UserMinusIcon className="size-4" aria-hidden />
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {isAdmin && addableUsers.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted">Add people</p>
                  <div className="max-h-40 divide-y divide-border overflow-y-auto rounded-xl border border-border">
                    {addableUsers.map((user) => (
                      <div key={user._id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{user.fullName}</p>
                          <p className="truncate text-xs text-muted">{user.email}</p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          isDisabled={isUpdating}
                          onPress={() => handleAddMember(user._id)}
                        >
                          <PlusIcon className="size-3.5" aria-hidden />
                          Add
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </Modal.Body>

            <Modal.Footer className="flex justify-between border-t border-border pt-3">
              <Button
                size="sm"
                variant="danger"
                isDisabled={isUpdating}
                onPress={handleLeave}
              >
                <LogOutIcon className="size-4" aria-hidden />
                Leave group
              </Button>
              <Button size="sm" variant="ghost" onPress={modal.close}>
                Close
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  );
}
