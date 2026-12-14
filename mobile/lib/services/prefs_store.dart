import 'package:shared_preferences/shared_preferences.dart';

import 'key_value_store.dart';

/// Implementasi [KeyValueStore] di atas shared_preferences.
class PrefsStore implements KeyValueStore {
  PrefsStore(this.prefs);
  final SharedPreferences prefs;

  @override
  String? getString(String key) => prefs.getString(key);
  @override
  Future<void> setString(String key, String value) async => prefs.setString(key, value);
  @override
  bool? getBool(String key) => prefs.getBool(key);
  @override
  Future<void> setBool(String key, bool value) async => prefs.setBool(key, value);
  @override
  Future<void> remove(String key) async => prefs.remove(key);
}
