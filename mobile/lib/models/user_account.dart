enum UserRole {
  customer('Pelanggan'),
  admin('Admin');

  const UserRole(this.label);
  final String label;

  static UserRole parse(String? v) =>
      UserRole.values.firstWhere((r) => r.name == v, orElse: () => UserRole.customer);
}

class UserAccount {
  const UserAccount({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.salt,
    required this.passwordHash,
    required this.createdAt,
  });

  final String id;
  final String name;
  final String email;
  final UserRole role;
  final String salt;
  final String passwordHash;
  final DateTime createdAt;

  String get initials {
    final parts = name.trim().split(RegExp(r'\s+')).where((e) => e.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return (parts.first.substring(0, 1) + parts[1].substring(0, 1)).toUpperCase();
  }

  UserAccount copyWith({String? name}) => UserAccount(
        id: id,
        name: name ?? this.name,
        email: email,
        role: role,
        salt: salt,
        passwordHash: passwordHash,
        createdAt: createdAt,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'email': email,
        'role': role.name,
        'salt': salt,
        'hash': passwordHash,
        'createdAt': createdAt.toIso8601String(),
      };

  factory UserAccount.fromJson(Map<String, dynamic> j) => UserAccount(
        id: j['id'] as String,
        name: j['name'] as String,
        email: j['email'] as String,
        role: UserRole.parse(j['role'] as String?),
        salt: j['salt'] as String,
        passwordHash: j['hash'] as String,
        createdAt: DateTime.parse(j['createdAt'] as String),
      );
}
