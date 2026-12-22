import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { Card, Example } from './section';

export function NoticesSection() {
  const notify = useNotify();
  return (
    <Card>
      <Example title="Faixas" className="flex-col items-stretch">
        <Notice>
          Dá para reativar quando quiser, com o mesmo login e o histórico.
        </Notice>
        <Notice tone="success">O pagamento foi recebido.</Notice>
        <Notice tone="warning">
          Os termos mudaram. A paciente precisa assinar de novo.
        </Notice>
        <Notice tone="error">Já existe um cadastro com este CPF.</Notice>
      </Example>
      <Example title="Avisos curtos: o de sucesso some em 6 segundos, e o de erro fica até o OK">
        <Button
          variant="secondary"
          onClick={() => notify.success('Dados salvos.')}
        >
          Aviso de sucesso
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            notify.error('Escolha uma imagem JPG ou PNG de até 5 MB.')
          }
        >
          Aviso de erro
        </Button>
      </Example>
    </Card>
  );
}
