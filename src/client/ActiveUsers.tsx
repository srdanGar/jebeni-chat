import React from "react";
import { Icon } from "./Icon";

interface ActiveUsersProps {
  showActiveUsers: boolean;
  onSetShowActiveUsers: (show: boolean) => void;
  activeUsers: Array<{ user: string; timestamp: string }>;
}

export const ActiveUsers: React.FC<ActiveUsersProps> = ({
  showActiveUsers,
  onSetShowActiveUsers,
  activeUsers,
}) => {
  return (
    <>
      <button
        onClick={() => onSetShowActiveUsers(!showActiveUsers)}
        className="active-users-button"
        title="Show active users"
        aria-label="Recent activity"
        aria-expanded={showActiveUsers}
        aria-controls="active-users-panel"
      >
        <Icon name="users" /><span>Activity</span>
      </button>

      {showActiveUsers && (
        <section className="active-users-popup" id="active-users-panel" aria-label="Recent activity">
          <div className="active-users-header">
            <div><h2>Recent activity</h2><p>People who posted in the last hour</p></div>
            <button
              onClick={() => onSetShowActiveUsers(false)}
              className="close-button"
              aria-label="Close activity panel"
            >
              ×
            </button>
          </div>
          <div className="users-list">
            {activeUsers.length === 0 && <p className="menu-empty-state">No recent activity. Start the conversation.</p>}
            {activeUsers.map(({ user, timestamp }) => (
              <div key={user} className="user-row">
                <span className="user-nick">{user}</span>
                <span className="user-last-seen">
                  {new Date(timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
};
