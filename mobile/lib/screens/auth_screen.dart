import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../core/validators.dart';
import '../services/auth_service.dart';
import '../state/session_state.dart';
import '../three_d/garment_models.dart';
import '../three_d/model_view.dart';
import '../widgets/web_model_view.dart';
import '../widgets/aurora.dart';
import '../widgets/common.dart';

/// Masuk / Daftar dengan validasi form, kekuatan sandi, dan akun demo.
class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _pass = TextEditingController();
  final _confirm = TextEditingController();
  bool _register = false;
  bool _hide = true;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _pass.dispose();
    _confirm.dispose();
    super.dispose();
  }

  void _switch(bool reg) {
    if (_register == reg) return;
    setState(() {
      _register = reg;
      _error = null;
    });
    _formKey.currentState?.reset();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final session = context.read<SessionState>();
    final err = _register
        ? await session.register(_name.text, _email.text, _pass.text, _confirm.text)
        : await session.login(_email.text, _pass.text);
    if (!mounted) return;
    if (err != null) {
      HapticFeedback.heavyImpact();
      setState(() {
        _busy = false;
        _error = err;
      });
    }
    // Berhasil: Gate otomatis berpindah ke beranda sesuai peran.
  }

  void _fillDemo(bool admin) {
    setState(() {
      _register = false;
      _error = null;
      _email.text = admin ? AuthService.demoAdminEmail : AuthService.demoCustomerEmail;
      _pass.text = admin ? AuthService.demoAdminPassword : AuthService.demoCustomerPassword;
    });
  }

  @override
  Widget build(BuildContext context) {
    final strength = Validators.passwordStrength(_pass.text);
    return Scaffold(
      resizeToAvoidBottomInset: true,
      body: AuroraBackground(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s2, VSpace.s5, VSpace.s8),
            children: [
              const SizedBox(
                height: 190,
                child: WebModelView(
                  productId: 'dress-001',
                  colorName: 'Original',
                  interactive: false,
                  fallback: Model3DView(
                    spec: GarmentSpec(
                      kind: GarmentKind.dress,
                      style: GarmentStyle.corsetGown,
                      chestCm: 88,
                      waistCm: 72,
                      hipCm: 94,
                      lengthCm: 143,
                      sleeveCm: 0,
                    ),
                    fabricColor: Color(0xFFD4C5B0),
                    interactive: false,
                    fillFactor: 1,
                  ),
                ),
              ),
              const Center(child: VLogo(size: 38)),
              const SizedBox(height: VSpace.s2),
              Center(
                child: Text(
                  _register ? 'Buat akun baru' : 'Selamat datang kembali',
                  style: VText.body(14, color: VColors.textSecondary),
                ),
              ),
              const SizedBox(height: VSpace.s5),
              _Segmented(register: _register, onChanged: _switch),
              const SizedBox(height: VSpace.s4),
              GlassCard(
                strong: true,
                padding: const EdgeInsets.all(VSpace.s5),
                child: Form(
                  key: _formKey,
                  autovalidateMode: AutovalidateMode.onUserInteraction,
                  child: Column(
                    children: [
                      if (_register) ...[
                        TextFormField(
                          controller: _name,
                          textCapitalization: TextCapitalization.words,
                          textInputAction: TextInputAction.next,
                          decoration: const InputDecoration(hintText: 'Nama lengkap', prefixIcon: Icon(Icons.person_outline)),
                          validator: Validators.name,
                        ),
                        const SizedBox(height: VSpace.s3),
                      ],
                      TextFormField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        autocorrect: false,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(hintText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
                        validator: Validators.email,
                      ),
                      const SizedBox(height: VSpace.s3),
                      TextFormField(
                        controller: _pass,
                        obscureText: _hide,
                        onChanged: (_) => setState(() {}),
                        textInputAction: _register ? TextInputAction.next : TextInputAction.done,
                        onFieldSubmitted: (_) => _register ? null : _submit(),
                        decoration: InputDecoration(
                          hintText: 'Kata sandi',
                          prefixIcon: const Icon(Icons.lock_outline),
                          suffixIcon: IconButton(
                            tooltip: _hide ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi',
                            icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                            onPressed: () => setState(() => _hide = !_hide),
                          ),
                        ),
                        validator: _register ? Validators.password : (v) => (v ?? '').isEmpty ? 'Kata sandi wajib diisi' : null,
                      ),
                      if (_register) ...[
                        const SizedBox(height: VSpace.s3),
                        _StrengthBar(strength: strength, empty: _pass.text.isEmpty),
                        const SizedBox(height: VSpace.s3),
                        TextFormField(
                          controller: _confirm,
                          obscureText: _hide,
                          textInputAction: TextInputAction.done,
                          onFieldSubmitted: (_) => _submit(),
                          decoration: const InputDecoration(hintText: 'Ulangi kata sandi', prefixIcon: Icon(Icons.lock_reset_outlined)),
                          validator: (v) => Validators.confirm(v, _pass.text),
                        ),
                      ],
                      if (_error != null) ...[
                        const SizedBox(height: VSpace.s4),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(VSpace.s3),
                          decoration: BoxDecoration(
                            color: VColors.errorBg,
                            borderRadius: BorderRadius.circular(VRadius.md),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Icon(Icons.error_outline, size: 18, color: VColors.error),
                              const SizedBox(width: VSpace.s2),
                              Expanded(child: Text(_error!, style: VText.body(13, color: VColors.error))),
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: VSpace.s5),
                      PrimaryButton(
                        label: _busy ? 'Memproses…' : (_register ? 'Daftar' : 'Masuk'),
                        icon: _register ? Icons.person_add_alt_1_outlined : Icons.login_rounded,
                        onPressed: _busy ? null : _submit,
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: VSpace.s5),
              Row(children: [
                const Expanded(child: Divider()),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: VSpace.s3),
                  child: Text('AKUN DEMO', style: VText.label(10)),
                ),
                const Expanded(child: Divider()),
              ]),
              const SizedBox(height: VSpace.s3),
              Row(
                children: [
                  Expanded(
                    child: GhostButton(label: 'Pelanggan', icon: Icons.shopping_bag_outlined, onPressed: () => _fillDemo(false)),
                  ),
                  const SizedBox(width: VSpace.s3),
                  Expanded(
                    child: GhostButton(label: 'Admin', icon: Icons.admin_panel_settings_outlined, onPressed: () => _fillDemo(true)),
                  ),
                ],
              ),
              const SizedBox(height: VSpace.s3),
              Text(
                'Ketuk salah satu untuk mengisi form otomatis, lalu tekan Masuk.',
                textAlign: TextAlign.center,
                style: VText.body(12, color: VColors.textSecondary),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Segmented extends StatelessWidget {
  const _Segmented({required this.register, required this.onChanged});
  final bool register;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget tab(String label, bool value) {
      final selected = register == value;
      return Expanded(
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => onChanged(value),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 220),
            height: 46,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              gradient: selected ? VColors.metal : null,
              borderRadius: BorderRadius.circular(VRadius.full),
            ),
            child: Text(label.toUpperCase(),
                style: VText.label(12, color: selected ? VColors.bg : VColors.textSecondary, weight: FontWeight.w700)),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: VColors.surfaceMuted,
        borderRadius: BorderRadius.circular(VRadius.full),
        border: Border.all(color: VColors.border),
      ),
      child: Row(children: [tab('Masuk', false), tab('Daftar', true)]),
    );
  }
}

class _StrengthBar extends StatelessWidget {
  const _StrengthBar({required this.strength, required this.empty});
  final int strength;
  final bool empty;

  @override
  Widget build(BuildContext context) {
    const labels = ['Lemah', 'Cukup', 'Baik', 'Kuat', 'Sangat kuat'];
    const colors = [VColors.error, VColors.warning, VColors.warning, VColors.success, VColors.success];
    return Row(
      children: [
        for (var i = 0; i < 4; i++)
          Expanded(
            child: Container(
              height: 4,
              margin: EdgeInsets.only(right: i < 3 ? 4 : 0),
              decoration: BoxDecoration(
                color: !empty && i < strength ? colors[strength] : VColors.border,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
        const SizedBox(width: VSpace.s3),
        Text(empty ? '—' : labels[strength], style: VText.body(12, color: VColors.textSecondary)),
      ],
    );
  }
}
