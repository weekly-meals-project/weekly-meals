import Icon from "../ui/Icon";
import { useNotifications } from "../../context/NotificationContext";
import { formatNotificationTime } from "../../utils/notifications";

/** The panel opened from the bell: list, read/unread state, mark one or all as read, delete. */
export default function NotificationDropdown() {
  const {
    notifications,
    unreadCount,
    markRead,
    markAllRead,
    remove,
    groupInvitations,
    respondingInvitationId,
    respondToGroupInvitation,
  } = useNotifications();
  return (
    <div className="nav__bellpanel is-open" role="dialog" aria-label="Recent notifications">
      <div className="nav__bellhead">
        <span>Notifications{unreadCount > 0 ? ` (${unreadCount} new)` : ""}</span>
        {notifications.some((item) => !item.isRead) && (
          <button type="button" className="nav__bellread" onClick={markAllRead}>Mark all as read</button>
        )}
      </div>
      {notifications.length === 0 && groupInvitations.length === 0 ? (
        <div className="nav__bellempty">
          <p>You're all caught up.</p>
          <small>New notifications will appear here.</small>
        </div>
      ) : (
        <div className="nav__belllist">
          {groupInvitations.map((invitation) => (
            <div key={invitation.id} className="nav__bellitem nav__bellitem--info is-unread">
              <span className="nav__bellitem-icon" aria-hidden="true"><Icon name="bell" size={15} /></span>
              <span className="nav__bellitem-body">
                <strong>Group invitation</strong>
                {`${invitation.inviterName} invited you to join "${invitation.groupName}".`}
                <small><time dateTime={invitation.createdAt}>{formatNotificationTime(invitation.createdAt)}</time></small>
                <span className="nav__invite-actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => respondToGroupInvitation(invitation.id, "accept")}
                    disabled={respondingInvitationId !== ""}
                  >
                    {respondingInvitationId === invitation.id ? "Responding…" : "Accept"}
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => respondToGroupInvitation(invitation.id, "decline")}
                    disabled={respondingInvitationId !== ""}
                  >
                    Decline
                  </button>
                </span>
              </span>
            </div>
          ))}
          {notifications.map((item) => (
            <div key={item.id} className={`nav__bellitem nav__bellitem--${item.type}${item.isRead ? "" : " is-unread"}`}>
              <span className="nav__bellitem-icon" aria-hidden="true">
                <Icon name={item.type === "success" ? "check" : item.type === "warning" || item.type === "error" ? "alert" : "bell"} size={15} />
              </span>
              <span className="nav__bellitem-body">
                <strong>{item.title}{!item.isRead && <i className="nav__unread-dot" aria-hidden="true" />}</strong>
                {item.message}
                <small><time dateTime={item.createdAt}>{formatNotificationTime(item.createdAt)}</time></small>
              </span>
              <span className="nav__bellitem-actions">
                {!item.isRead && (
                  <button type="button" className="nav__bellitem-btn" onClick={() => markRead(item.id)} aria-label={`Mark "${item.title}" as read`} title="Mark as read">
                    <Icon name="check" size={14} />
                  </button>
                )}
                <button type="button" className="nav__bellitem-btn nav__bellitem-btn--danger" onClick={() => remove(item.id)} aria-label={`Dismiss "${item.title}"`} title="Dismiss">
                  <Icon name="close" size={14} />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
