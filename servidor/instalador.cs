// Instalador do editor: dois cliques e pronto. Traz o editor inteiro (com o Node) dentro de si, instala na
// pasta do usuário (sem pedir senha de administrador), cria os atalhos e abre. Rodar de novo atualiza o
// editor sem tocar nos projetos. Compilado pelo csc do Windows (C# 5) por servidor/instalador.mjs.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("Instalar @TITULO@")]
[assembly: AssemblyProduct("@TITULO@")]

static class Instalador
{
	const string TITULO = "@TITULO@";

	[STAThread]
	static int Main(string[] argumentos)
	{
		string pasta = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\@PASTA@");
		string pastaDosAtalhos = null; // usado nos testes
		bool silencioso = false, abrir = true, atalhos = true;
		for (int i = 0; i < argumentos.Length; i++)
		{
			if (argumentos[i] == "--pasta" && i + 1 < argumentos.Length) pasta = Path.GetFullPath(argumentos[++i]);
			else if (argumentos[i] == "--atalhos-em" && i + 1 < argumentos.Length) pastaDosAtalhos = Path.GetFullPath(argumentos[++i]);
			else if (argumentos[i] == "--silencioso") silencioso = true;
			else if (argumentos[i] == "--sem-abrir") abrir = false;
			else if (argumentos[i] == "--sem-atalhos") atalhos = false;
		}
		if (silencioso)
		{
			try { Instalar(pasta, atalhos, pastaDosAtalhos, null); }
			catch (Exception e) { File.WriteAllText(pasta.TrimEnd('\\') + "-erro.txt", e.ToString()); return 1; }
			if (abrir) AbrirEditor(pasta);
			return 0;
		}

		Application.EnableVisualStyles();
		Form janela = new Form { Text = "Instalar " + TITULO, ClientSize = new Size(460, 138), FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, StartPosition = FormStartPosition.CenterScreen, Font = new Font("Segoe UI", 9f), BackColor = Color.White };
		try { janela.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
		Label titulo = new Label { Text = "Instalando o " + TITULO + "...", Font = new Font("Segoe UI Semibold", 12f), Location = new Point(20, 18), AutoSize = true };
		ProgressBar barra = new ProgressBar { Location = new Point(22, 58), Size = new Size(416, 14) };
		Label detalhe = new Label { Text = pasta, ForeColor = Color.FromArgb(110, 115, 135), Location = new Point(20, 84), Size = new Size(420, 40) };
		janela.Controls.AddRange(new Control[] { titulo, barra, detalhe });

		int saida = 0;
		BackgroundWorker obra = new BackgroundWorker { WorkerReportsProgress = true };
		obra.DoWork += delegate { Instalar(pasta, atalhos, pastaDosAtalhos, obra); };
		obra.ProgressChanged += delegate(object quem, ProgressChangedEventArgs e) { barra.Value = e.ProgressPercentage; };
		obra.RunWorkerCompleted += delegate(object quem, RunWorkerCompletedEventArgs e)
		{
			if (e.Error != null)
			{
				saida = 1;
				string motivo = e.Error is IOException || e.Error is UnauthorizedAccessException
					? "Um arquivo está em uso. Feche o editor (a janela minimizada na barra de tarefas) e rode o instalador de novo.\n\n" + e.Error.Message
					: e.Error.Message;
				MessageBox.Show(janela, motivo, "Não consegui instalar", MessageBoxButtons.OK, MessageBoxIcon.Warning);
				janela.Close();
				return;
			}
			barra.Value = 100;
			titulo.Text = "Pronto!";
			detalhe.Text = atalhos ? "O atalho está na Área de Trabalho e no menu Iniciar." : pasta;
			if (abrir) AbrirEditor(pasta);
			Timer fim = new Timer { Interval = abrir ? 3500 : 800 };
			fim.Tick += delegate { fim.Stop(); janela.Close(); };
			fim.Start();
		};
		janela.Shown += delegate
		{
			List<Process> abertos = EditorAberto(pasta);
			if (abertos.Count > 0)
			{
				string pergunta = "O " + TITULO + " está aberto. Fechar para atualizar?\n\nSe acabou de mexer em algo, espere o aviso de \"Salvo\" antes de responder.";
				if (MessageBox.Show(janela, pergunta, "Atualizar", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) { janela.Close(); return; }
				foreach (Process p in abertos) { try { p.Kill(); p.WaitForExit(5000); } catch (Exception) { } }
			}
			obra.RunWorkerAsync();
		};
		Application.Run(janela);
		return saida;
	}

	static void Instalar(string pasta, bool atalhos, string pastaDosAtalhos, BackgroundWorker obra)
	{
		string raiz = pasta.TrimEnd('\\') + "\\";
		// Antes de tocar em qualquer arquivo: com o editor aberto, a atualização ficaria pela metade.
		if (EditorAberto(pasta).Count > 0) throw new InvalidOperationException("O editor está aberto. Feche a janela minimizada na barra de tarefas e rode o instalador de novo.");
		Directory.CreateDirectory(raiz);
		string projetoLevado = null;
		using (Stream recurso = Assembly.GetExecutingAssembly().GetManifestResourceStream("editor.zip"))
		using (ZipArchive zip = new ZipArchive(recurso, ZipArchiveMode.Read))
		{
			// Um projeto que já existe aqui nunca é sobrescrito.
			HashSet<string> manter = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
			foreach (ZipArchiveEntry e in zip.Entries)
			{
				string[] partes = e.FullName.Split('/');
				if (partes.Length > 2 && partes[0] == "projetos")
				{
					projetoLevado = partes[1];
					if (Directory.Exists(Path.Combine(raiz, "projetos", partes[1]))) manter.Add(partes[1]);
				}
			}
			int feitos = 0, ultimo = -1;
			foreach (ZipArchiveEntry e in zip.Entries)
			{
				feitos++;
				string[] partes = e.FullName.Split('/');
				if (e.FullName.EndsWith("/") || (partes.Length > 2 && partes[0] == "projetos" && manter.Contains(partes[1]))) continue;
				string alvo = Path.GetFullPath(Path.Combine(raiz, e.FullName.Replace('/', '\\')));
				if (!alvo.StartsWith(raiz, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Instalador corrompido.");
				Directory.CreateDirectory(Path.GetDirectoryName(alvo));
				using (Stream origem = e.Open())
				using (FileStream destino = File.Create(alvo)) origem.CopyTo(destino);
				int parte = feitos * 98 / zip.Entries.Count;
				if (obra != null && parte != ultimo) obra.ReportProgress(ultimo = parte);
			}
		}
		if (projetoLevado != null && !File.Exists(raiz + "editor.json")) File.WriteAllText(raiz + "editor.json", "{ \"aberto\": \"" + projetoLevado + "\" }");

		// Para a IA (MCP): caminhos desta instalação.
		string json = "{\n  \"mcpServers\": {\n    \"vibe-engine\": {\n      \"command\": \"" + Barras(raiz + "node\\node.exe") + "\",\n      \"args\": [\"" + Barras(raiz + "mcp\\mcp.mjs") + "\"]\n    }\n  }\n}\n";
		File.WriteAllText(raiz + ".mcp.json", json, new UTF8Encoding(false));

		if (!atalhos) return;
		if (pastaDosAtalhos != null) Atalho(Path.Combine(pastaDosAtalhos, TITULO + ".lnk"), raiz);
		else
		{
			Atalho(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), TITULO + ".lnk"), raiz);
			Atalho(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), TITULO + ".lnk"), raiz);
		}
	}

	/** O servidor desta instalação, se estiver rodando. Outros programas Node não contam. */
	static List<Process> EditorAberto(string pasta)
	{
		List<Process> achados = new List<Process>();
		foreach (string relativo in new[] { "VibeEngine.exe", @"node\node.exe" })
		{
			string alvo = Path.GetFullPath(Path.Combine(pasta, relativo));
			foreach (Process p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(alvo)))
			{
				try { if (string.Equals(p.MainModule.FileName, alvo, StringComparison.OrdinalIgnoreCase)) achados.Add(p); }
				catch (Exception) { } // processos de outro usuário não podem ser consultados
			}
		}
		return achados;
	}

	static string Barras(string caminho) { return caminho.Replace("\\", "\\\\"); }

	static void Atalho(string arquivo, string raiz)
	{
		Directory.CreateDirectory(Path.GetDirectoryName(arquivo));
		Type tipo = Type.GetTypeFromProgID("WScript.Shell");
		object shell = Activator.CreateInstance(tipo);
		object atalho = tipo.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { arquivo });
		bool desktop = File.Exists(raiz + "VibeEngine.exe");
		Definir(atalho, "TargetPath", raiz + (desktop ? "VibeEngine.exe" : "node\\node.exe"));
		Definir(atalho, "Arguments", desktop ? "" : "servidor\\servidor.mjs --abrir");
		Definir(atalho, "WorkingDirectory", raiz.TrimEnd('\\'));
		Definir(atalho, "IconLocation", raiz + "editor.ico");
		Definir(atalho, "Description", "Abrir o " + TITULO);
		Definir(atalho, "WindowStyle", desktop ? 1 : 7);
		atalho.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, atalho, null);
	}

	static void Definir(object alvo, string nome, object valor)
	{
		alvo.GetType().InvokeMember(nome, BindingFlags.SetProperty, null, alvo, new object[] { valor });
	}

	static void AbrirEditor(string pasta)
	{
		string desktop = Path.Combine(pasta, "VibeEngine.exe");
		if (File.Exists(desktop))
		{
			Process.Start(new ProcessStartInfo(desktop) { WorkingDirectory = pasta });
			return;
		}
		Process.Start(new ProcessStartInfo(Path.Combine(pasta, @"node\node.exe"), @"servidor\servidor.mjs --abrir") { WorkingDirectory = pasta, WindowStyle = ProcessWindowStyle.Minimized });
	}
}
