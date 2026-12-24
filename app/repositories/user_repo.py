from dataclasses import dataclass
from typing import Dict, Optional

from app.core.security import hash_password


@dataclass(frozen=True)
class User:
    id: int
    username: str
    hashed_password: str
    is_admin: bool


class InMemoryUserRepository:
    def __init__(self) -> None:
        self._users: Dict[int, User] = {}
        self._username_index: Dict[str, int] = {}
        self._seed_default_users()

    def _seed_default_users(self) -> None:
        seed_accounts = [
            (1, "admin", "Admin@123", True),
            (2, "alice", "Alice@123", False),
            (3, "bob", "Bob@123", False),
        ]
        for user_id, username, raw_password, is_admin in seed_accounts:
            user = User(
                id=user_id,
                username=username,
                hashed_password=hash_password(raw_password),
                is_admin=is_admin,
            )
            self._users[user_id] = user
            self._username_index[username.lower()] = user_id

    def get_by_id(self, user_id: int) -> Optional[User]:
        return self._users.get(user_id)

    def get_by_username(self, username: str) -> Optional[User]:
        user_id = self._username_index.get(username.strip().lower())
        if user_id is None:
            return None
        return self._users.get(user_id)


user_repo = InMemoryUserRepository()
