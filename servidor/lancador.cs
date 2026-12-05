// O programa .exe de um jogo publicado: traz os arquivos do jogo dentro de si, serve-os só para este
// computador e abre uma janela de aplicativo do Edge (que já vem no Windows). Compilado pelo csc do
// próprio Windows (C# 5), sem nada para instalar. @TITULO@ é trocado por servidor/publicar.mjs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using Microsoft.Win32;

[assembly: AssemblyTitle("@TITULO@")]
[assembly: AssemblyProduct("@TITULO@")]

static class Jogo
{
	static readonly Dictionary<string, byte[]> arquivos = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
	static long ultimoSinal = 0;
	static string endereco;

	static void Main(string[] argumentos)
	{
		Carregar();
		TcpListener ouvinte = new TcpListener(IPAddress.Loopback, 0);
		ouvinte.Start();
		endereco = "127.0.0.1:" + ((IPEndPoint)ouvinte.LocalEndpoint).Port;
		Thread atender = new Thread(delegate ()
		{
			while (true)
			{
				TcpClient cliente = ouvinte.AcceptTcpClient();
				ThreadPool.QueueUserWorkItem(delegate { Responder(cliente); });
			}
		});
		atender.IsBackground = true;
		atender.Start();

		// Usados nos testes: --anotar <arquivo> grava o endereço; --oculto abre o navegador sem janela.
		string anotar = null;
		bool oculto = false;
		for (int i = 0; i < argumentos.Length; i++)
		{
			if (argumentos[i] == "--anotar" && i + 1 < argumentos.Length) anotar = argumentos[++i];
			if (argumentos[i] == "--oculto") oculto = true;
		}
		Process janela = Abrir("http://" + endereco + "/index.html?programa", oculto);
		DateTime inicio = DateTime.UtcNow;
		while (true)
		{
			Thread.Sleep(1000);
			long sinal = Interlocked.Read(ref ultimoSinal);
			double parado = sinal == 0 ? (DateTime.UtcNow - inicio).TotalSeconds : (DateTime.UtcNow - new DateTime(sinal)).TotalSeconds;
			if (anotar != null) File.WriteAllText(anotar, "http://" + endereco + "\n" + (sinal == 0 ? "sem sinal" : "jogo aberto"));
			bool fechada = janela != null && janela.HasExited;
			// Janela fechada e sem sinal: acabou. Minimizada, o navegador pode atrasar o sinal, por isso o prazo longo.
			if ((fechada && parado > 8) || parado > (janela != null && !fechada ? 600 : 120)) break;
		}
		try { if (oculto && janela != null && !janela.HasExited) janela.Kill(); } catch { }
	}

	static void Carregar()
	{
		using (Stream recurso = Assembly.GetExecutingAssembly().GetManifestResourceStream("jogo.zip"))
		using (ZipArchive zip = new ZipArchive(recurso, ZipArchiveMode.Read))
		{
			foreach (ZipArchiveEntry entrada in zip.Entries)
			{
				using (Stream origem = entrada.Open())
				using (MemoryStream copia = new MemoryStream())
				{
					origem.CopyTo(copia);
					arquivos["/" + entrada.FullName] = copia.ToArray();
				}
			}
		}
	}

	static void Responder(TcpClient cliente)
	{
		try
		{
			using (cliente)
			using (NetworkStream fluxo = cliente.GetStream())
			{
				fluxo.ReadTimeout = 10000;
				StreamReader leitor = new StreamReader(fluxo, Encoding.ASCII);
				string pedido = leitor.ReadLine();
				if (pedido == null) return;
				string host = null, linha;
				while (!string.IsNullOrEmpty(linha = leitor.ReadLine()))
					if (linha.StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) host = linha.Substring(5).Trim();
				string[] partes = pedido.Split(' ');
				if (partes.Length < 2 || host != endereco) { Enviar(fluxo, "403 Forbidden", "text/plain", new byte[0]); return; }
				string caminho = Uri.UnescapeDataString(partes[1].Split('?')[0]);
				if (caminho == "/") caminho = "/index.html";
				if (caminho == "/vivo")
				{
					Interlocked.Exchange(ref ultimoSinal, DateTime.UtcNow.Ticks);
					Enviar(fluxo, "204 No Content", "text/plain", new byte[0]);
					return;
				}
				byte[] conteudo;
				if (!arquivos.TryGetValue(caminho, out conteudo)) { Enviar(fluxo, "404 Not Found", "text/plain", new byte[0]); return; }
				Enviar(fluxo, "200 OK", Tipo(caminho), conteudo);
			}
		}
		catch (IOException) { }
		catch (SocketException) { }
	}

	static void Enviar(Stream fluxo, string estado, string tipo, byte[] conteudo)
	{
		byte[] cabecalho = Encoding.ASCII.GetBytes("HTTP/1.1 " + estado + "\r\nContent-Type: " + tipo + "\r\nContent-Length: " + conteudo.Length + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
		fluxo.Write(cabecalho, 0, cabecalho.Length);
		fluxo.Write(conteudo, 0, conteudo.Length);
	}

	static string Tipo(string caminho)
	{
		switch (Path.GetExtension(caminho).ToLowerInvariant())
		{
			case ".html": return "text/html; charset=utf-8";
			case ".js": case ".mjs": return "text/javascript; charset=utf-8";
			case ".json": return "application/json";
			case ".wasm": return "application/wasm";
			case ".png": return "image/png";
			case ".jpg": case ".jpeg": return "image/jpeg";
			case ".webp": return "image/webp";
			case ".mp3": return "audio/mpeg";
			case ".ogg": return "audio/ogg";
			case ".wav": return "audio/wav";
			default: return "application/octet-stream";
		}
	}

	static string Navegador()
	{
		string[] chaves = { "msedge.exe", "chrome.exe" };
		foreach (string nome in chaves)
		{
			foreach (RegistryKey raiz in new RegistryKey[] { Registry.CurrentUser, Registry.LocalMachine })
			{
				using (RegistryKey chave = raiz.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + nome))
				{
					string caminho = chave == null ? null : chave.GetValue(null) as string;
					if (caminho != null && File.Exists(caminho.Trim('"'))) return caminho.Trim('"');
				}
			}
		}
		return null;
	}

	static Process Abrir(string url, bool oculto)
	{
		string navegador = Navegador();
		if (navegador == null) { Process.Start(url); return null; } // navegador padrão
		// Perfil próprio: o jogo abre numa janela só dele, sem misturar com o navegador do jogador.
		string perfil = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "JogoPublicado", "@PERFIL@");
		string opcoes = "--app=\"" + url + "\" --user-data-dir=\"" + perfil + "\" --no-first-run --no-default-browser-check --start-maximized --autoplay-policy=no-user-gesture-required";
		if (oculto) opcoes += " --headless=new --enable-unsafe-swiftshader";
		return Process.Start(new ProcessStartInfo(navegador, opcoes) { UseShellExecute = false });
	}
}
